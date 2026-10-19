import type { Note } from './types';
import { phoneme, segmentNote } from './phonemes';

export interface VoiceOpts {
  sampleRate: number;
  duration: number;
  lofi: boolean;
  formantScale: number;
}

const ATTACK = 0.02;
const RELEASE = 0.05;
const BLEND = 0.03;
const BLOCK = 16; // samples between resonator coefficient updates
const GAIN = 0.12;
const NOISE_GAIN = 0.9; // target noise RMS scale after band normalisation
const VOICE_TARGET = 1.6; // vowel output RMS (pre-GAIN) the voice AGC converges to
const AGC_TAU = 0.06; // seconds
const NF = 128; // analysis points for loudness normalisation
const TP = 0.4; // glottal rise fraction
const TN = 0.16; // glottal fall fraction
const VIB_HZ = 5.5;
const VIB_CENTS = 30;
const VIB_START = 0.2;
const VIB_FADE = 0.2;

// Scratch state, reused across calls (no per-sample allocation).
const rc = new Float64Array(4); // resonator a
const rb = new Float64Array(4);
const rcc = new Float64Array(4);
const y1 = new Float64Array(4);
const y2 = new Float64Array(4);
const fNow = new Float64Array(4);
const bwNow = new Float64Array(4);
const ny1 = new Float64Array(2); // noise-path resonator state (F3, F4 only)
const ny2 = new Float64Array(2);

// Log-spaced analysis points used to equalise vowel loudness and noise band level.
const AW = new Float64Array(NF);
const AC1 = new Float64Array(NF);
const AS1 = new Float64Array(NF);
const AC2 = new Float64Array(NF);
const AS2 = new Float64Array(NF);
let analysisSr = 0;
function initAnalysis(sr: number): void {
  if (analysisSr === sr) return;
  analysisSr = sr;
  for (let j = 0; j < NF; j++) {
    const f = Math.min(100 * Math.pow(100, j / (NF - 1)), 0.45 * sr);
    const w = (2 * Math.PI * f) / sr;
    AW[j] = f;
    AC1[j] = Math.cos(w);
    AS1[j] = Math.sin(w);
    AC2[j] = Math.cos(2 * w);
    AS2[j] = Math.sin(2 * w);
  }
}
let noisePow = 0;
// Fills noisePow: mean power gain of the F3+F4 noise path (white-noise input).
function analyse(): void {
  let pn = 0;
  let sw = 0;
  for (let j = 0; j < NF; j++) {
    let mn = 1;
    for (let k = 2; k < 4; k++) {
      const re = 1 - rb[k] * AC1[j] - rcc[k] * AC2[j];
      const im = rb[k] * AS1[j] + rcc[k] * AS2[j];
      const h = (rc[k] * rc[k]) / (re * re + im * im);
      mn *= h;
    }
    pn += AW[j] * mn;
    sw += AW[j];
  }
  noisePow = pn / sw;
}

function glottal(p: number): number {
  if (p < TP) return 0.5 * (1 - Math.cos((Math.PI * p) / TP));
  if (p < TP + TN) return Math.cos((Math.PI / 2) * ((p - TP) / TN));
  return 0;
}

export function renderVoice(notes: Note[], opts: VoiceOpts): Float32Array {
  const sr = opts.sampleRate;
  const total = Math.round(opts.duration * sr);
  const out = new Float32Array(total);
  const fmax = 0.45 * sr;
  initAnalysis(sr);
  const scale = opts.formantScale;
  let rng = 0x9e3779b9 | 0;

  for (const note of notes) {
    const segs = segmentNote(note);
    if (segs.length === 0) continue;
    const specs = segs.map((s) => phoneme(s.code));
    const nSeg = segs.length;
    const i0 = Math.max(0, Math.floor(note.start * sr));
    const endT = note.start + note.dur;
    const i1 = Math.min(total, Math.ceil((endT + RELEASE) * sr));
    const f0 = 440 * Math.pow(2, (note.pitch - 69) / 12);

    y1.fill(0);
    y2.fill(0);
    ny1.fill(0);
    ny2.fill(0);
    let phase = 0;
    let prevG = 0;
    let seg = 0;
    let freq = f0;
    let dphase = f0 / sr;
    let noiseAmp = 0;
    let voiceAmp = 1;
    let lastSeg = -1;
    let lvlNow = 1;
    let ms = VOICE_TARGET * VOICE_TARGET; // running mean-square of the voice branch
    const agcA = 1 / (AGC_TAU * sr);
    let nGain = 0;

    for (let i = i0; i < i1; i++) {
      const t = i / sr;
      if ((i - i0) % BLOCK === 0) {
        while (seg < nSeg - 1 && t >= segs[seg].end) seg++;
        const cur = specs[seg];
        const a = seg === 0 ? 1 : Math.min(1, Math.max(0, (t - segs[seg].start) / BLEND));
        const prev = seg === 0 ? cur : specs[seg - 1];
        for (let k = 0; k < 4; k++) {
          let f = (prev.f[k] + (cur.f[k] - prev.f[k]) * a) * scale;
          if (f > fmax) f = fmax;
          if (f < 50) f = 50;
          fNow[k] = f;
          bwNow[k] = prev.bw[k] + (cur.bw[k] - prev.bw[k]) * a;
          const r = Math.exp((-Math.PI * bwNow[k]) / sr);
          const c = -r * r;
          const b = 2 * r * Math.cos((2 * Math.PI * f) / sr);
          rcc[k] = c;
          rb[k] = b;
          rc[k] = 1 - b - c;
        }
        voiceAmp = prev.voice + (cur.voice - prev.voice) * a;
        noiseAmp = prev.noise + (cur.noise - prev.noise) * a;
        // Steady segments reuse the previous analysis; transitions refresh every 4th block.
        const blk = ((i - i0) / BLOCK) | 0;
        if (prev.noise > 0 || cur.noise > 0) {
          if (seg !== lastSeg || (a < 1 && blk % 4 === 0) || blk === 0) analyse();
        }
        lastSeg = seg;
        // Vowels are level-matched; voiced consonants sit 6 dB lower.
        const lvl = (prev.vowel ? 1 : 0.5) + ((cur.vowel ? 1 : 0.5) - (prev.vowel ? 1 : 0.5)) * a;
        lvlNow = lvl;
        nGain = Math.min(1e3, 1 / Math.sqrt(noisePow + 1e-12)) * noiseAmp * NOISE_GAIN;
        // vibrato
        const tn = t - note.start;
        const fade = Math.min(1, Math.max(0, (tn - VIB_START) / VIB_FADE));
        const cents = VIB_CENTS * fade * Math.sin(2 * Math.PI * VIB_HZ * tn);
        freq = cents === 0 ? f0 : f0 * Math.pow(2, cents / 1200);
        dphase = freq / sr;
      }

      phase += dphase;
      if (phase >= 1) phase -= 1;
      const g = glottal(phase);
      const dg = (g - prevG) / dphase / 10; // differentiated flow, f0-independent level
      prevG = g;

      rng ^= rng << 13;
      rng ^= rng >>> 17;
      rng ^= rng << 5;
      const noise = rng / 2147483648;

      let x = voiceAmp * dg;
      for (let k = 0; k < 4; k++) {
        const y = rc[k] * x + rb[k] * y1[k] + rcc[k] * y2[k];
        y2[k] = y1[k];
        y1[k] = y;
        x = y;
      }
      ms += (x * x - ms) * agcA;
      x *= Math.min(10, Math.max(0.1, VOICE_TARGET / Math.sqrt(ms + 1e-12))) * lvlNow;
      // Frication noise excites only the upper formants (F3, F4), so S sits above SH.
      let xn = noise;
      for (let k = 0; k < 2; k++) {
        const y = rc[k + 2] * xn + rb[k + 2] * ny1[k] + rcc[k + 2] * ny2[k];
        ny2[k] = ny1[k];
        ny1[k] = y;
        xn = y;
      }
      x += xn * nGain;

      const tn = t - note.start;
      let env = tn < ATTACK ? Math.max(0, tn) / ATTACK : 1;
      if (t > endT) env = Math.min(env, Math.max(0, 1 - (t - endT) / RELEASE));
      out[i] += x * env * GAIN;
    }
  }

  for (let i = 0; i < total; i++) {
    let v = Math.tanh(out[i]);
    if (opts.lofi) {
      if (i & 1) v = out[i - 1];
      else v = Math.round(v * 32) / 32;
    }
    out[i] = v;
  }
  return out;
}
