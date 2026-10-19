import type { Note, PhonemeSpec } from './types';
import { phoneme, segmentNote } from './phonemes';

export interface VoiceOpts {
  sampleRate: number;
  duration: number;
  lofi: boolean;
  formantScale: number;
  voice?: number; // doll index 0-7: fixed ensemble offsets (see ensemble())
}

const ATTACK = 0.02; // voicing only: noise and bursts start at full level
const RELEASE = 0.05;
const BLEND = 0.03;
const STOP_BLEND = 0.005; // amplitude blend into/out of stops, so closures are really silent
const BURST = 0.008;
const BURST_GAIN = 2;
const RELEASE_FRIC = 0.5; // frication level after the burst, relative to the stop's noise
const VOICE_BAR = 0.1; // voiced-stop closure level
const ASP = 0.03; // aspiration (voice onset time) after voiceless stops
const ASP_LEVEL = 0.02; // scaled with NOISE_GAIN
const GLIDE_AT = 0.35; // diphthong glide starts at this fraction of the vowel...
const GLIDE_LEN = 0.2; // ...and lasts this long (s), capped at 40% of the vowel
const GLIDE_DEPTH = 0.75; // fraction of the way to the glide target (Choir reference: softer 2 kHz band)
const ARTIC = 0.04; // gap before a consonant-onset note (Choir reference sings slightly detached)
const BLOCK = 16; // samples between resonator coefficient updates
const GAIN = 0.12;
const NOISE_GAIN = 0.05; // noise RMS after band normalisation (Choir reference: consonants are gaps + faint ticks, not hiss)
const VOICE_TARGET = 1.6; // vowel output RMS (pre-GAIN) the voice AGC converges to
const AGC_TAU = 0.06; // seconds; adapts during settled vowels only
const TP = 0.4; // glottal rise fraction
const TN = 0.16; // glottal fall fraction
const VIB_HZ = 5.5;
// Phrasing: arc over each phrase, slight accent on long notes, breath before the next phrase.
const PHRASE_GAP = 0.1; // a rest this long ends a phrase
const PHRASE_LONG = 2; // ...as does a note this many times the median length
const ARC_START = 0.85, ARC_PEAK = 1, ARC_PEAK_AT = 0.6, ARC_END = 0.8;
const ACCENT = 0.12; // gain per octave of note length vs the median, clamped to +-1 octave
const BREATH = 0.12;
// Ensemble: fixed per-doll offsets so eight voices don't sound like one copied.
const ENS_CENTS = [-4, 3, -2, 4, -3, 2, -5, 1];
const ENS_DELAY = [0, 0.007, 0.003, 0.011, 0.005, 0.009, 0.002, 0.012];
const ENS_VIB = [5.4, 5.7, 5.3, 5.6, 5.5, 5.8, 5.2, 5.65];
const ANTIC = 0.04; // anticipatory coarticulation: last 40 ms of a vowel before a consonant...
const ANTIC_DEPTH = 0.4; // ...moves F1-F3 this far toward it
const VIB_CENTS = 30;
const VIB_START = 0.6; // Choir reference: straight tone first, vibrato only on long notes
const VIB_FADE = 0.5;
// Fixed fifth formant on a parallel branch (Klatt), so it adds energy near 4 kHz without
// lifting F3/F4 like a cascade stage would. Grid-fitted to the Choir reference spectrum.
const F5_HZ = 4000;
const F5_BW = 200;
const F5_GAIN = 0.03;

// Scratch state, reused across calls (no per-sample allocation).
const rc = new Float64Array(4); // resonator a
const rb = new Float64Array(4);
const rcc = new Float64Array(4);
const y1 = new Float64Array(4);
const y2 = new Float64Array(4);
const cf = new Float64Array(4); // current target formants

// Frication band-pass (RBJ constant-peak biquad), scaled to unit output power for white noise.
const bq = new Float64Array(5); // b0, b2 (b1 = 0), a1, a2, gain
function setBand(centre: number, width: number, sr: number): void {
  const fc = Math.min(centre, 0.45 * sr);
  const w0 = (2 * Math.PI * fc) / sr;
  const alpha = Math.sin(w0) / (2 * Math.max(0.3, fc / width));
  const a0 = 1 + alpha;
  const b0 = alpha / a0, a1 = (-2 * Math.cos(w0)) / a0, a2 = (1 - alpha) / a0;
  // mean |H|^2 over 0..pi for white-noise power normalisation
  let p = 0;
  const N = 256;
  for (let j = 0; j < N; j++) {
    const w = (Math.PI * (j + 0.5)) / N;
    const nr = b0 - b0 * Math.cos(2 * w), ni = b0 * Math.sin(2 * w);
    const dr = 1 + a1 * Math.cos(w) + a2 * Math.cos(2 * w), di = -(a1 * Math.sin(w) + a2 * Math.sin(2 * w));
    p += (nr * nr + ni * ni) / (dr * dr + di * di);
  }
  bq[0] = b0; bq[1] = -b0; bq[2] = a1; bq[3] = a2; bq[4] = 1 / Math.sqrt(p / N);
}

/** Per note (in start order): phrase-arc x accent gain, and duration after the breath. */
export function phraseShape(notes: Note[]): { gain: number; dur: number }[] {
  const ns = [...notes].sort((a, b) => a.start - b.start);
  if (ns.length === 0) return [];
  const sorted = ns.map((n) => n.dur).sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)];
  const out: { gain: number; dur: number }[] = [];
  let first = 0;
  ns.forEach((n, i) => {
    const nx = ns[i + 1];
    const gap = nx ? nx.start - (n.start + n.dur) : Infinity;
    if (nx && gap < PHRASE_GAP && n.dur < PHRASE_LONG * median) return;
    // phrase = ns[first..i]
    const t0 = ns[first].start, span = n.start + n.dur - t0;
    for (let k = first; k <= i; k++) {
      const m = ns[k], p = (m.start + m.dur / 2 - t0) / span;
      const arc = p < ARC_PEAK_AT ? ARC_START + (ARC_PEAK - ARC_START) * (p / ARC_PEAK_AT)
        : ARC_PEAK + (ARC_END - ARC_PEAK) * ((p - ARC_PEAK_AT) / (1 - ARC_PEAK_AT));
      const acc = 1 + ACCENT * Math.min(1, Math.max(-1, Math.log2(m.dur / median)));
      out.push({ gain: arc * acc, dur: m.dur });
    }
    if (nx && gap < PHRASE_GAP) out[i].dur = Math.max(n.dur * 0.5, n.dur - BREATH);
    first = i + 1;
  });
  return out;
}

/** Fixed per-doll offsets: pitch (cents), onset delay (s), vibrato rate (Hz). Neutral when undefined. */
export function ensemble(voice: number | undefined): { cents: number; delay: number; vibHz: number } {
  if (voice === undefined) return { cents: 0, delay: 0, vibHz: VIB_HZ };
  const i = ((voice % 8) + 8) % 8;
  return { cents: ENS_CENTS[i], delay: ENS_DELAY[i], vibHz: ENS_VIB[i] };
}

/** Shorten a note by ARTIC when the next note follows directly and starts with a consonant. */
function articulate<T extends Note>(notes: T[]): T[] {
  const ns = [...notes].sort((a, b) => a.start - b.start);
  return ns.map((n, i) => {
    const nx = ns[i + 1];
    const tied = nx && nx.start - (n.start + n.dur) < 0.01;
    const consonant = nx && nx.phonemes.length > 0 && !phoneme(nx.phonemes[0]).vowel;
    return tied && consonant ? { ...n, dur: Math.max(n.dur * 0.5, n.dur - ARTIC) } : n;
  });
}

/** Target formants of a phoneme `ts` seconds into its segment (diphthongs glide toward `glide`). */
export function formantsAt(spec: PhonemeSpec, ts: number, segLen: number, outF: Float64Array = new Float64Array(4)): Float64Array {
  const g = spec.glide;
  const gl = g ? GLIDE_DEPTH * Math.min(1, Math.max(0, (ts - GLIDE_AT * segLen) / Math.min(GLIDE_LEN, 0.4 * segLen))) : 0;
  for (let k = 0; k < 4; k++) outF[k] = g ? spec.f[k] + (g[k] - spec.f[k]) * gl : spec.f[k];
  return outF;
}

/**
 * Formant targets `ts` into segment `cur`: blend in from `prev` over BLEND, diphthong glide, and
 * (vowel followed by a consonant `next` in the same note) a move toward `next` over the last ANTIC.
 */
export function formantTarget(prev: PhonemeSpec | null, cur: PhonemeSpec, next: PhonemeSpec | null, ts: number, segLen: number, outF: Float64Array = new Float64Array(4)): Float64Array {
  formantsAt(cur, ts, segLen, outF);
  if (prev) {
    const a = Math.min(1, Math.max(0, ts / BLEND));
    const pf = prev.glide ?? prev.f;
    for (let k = 0; k < 4; k++) outF[k] = pf[k] + (outF[k] - pf[k]) * a;
  }
  if (next && cur.vowel && !next.vowel) {
    const w = ANTIC_DEPTH * Math.min(1, Math.max(0, (ts - (segLen - ANTIC)) / ANTIC));
    for (let k = 0; k < 3; k++) outF[k] += (next.f[k] - outF[k]) * w;
  }
  return outF;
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
  const scale = opts.formantScale;
  let rng = 0x9e3779b9 | 0;

  const ens = ensemble(opts.voice);
  const tune = Math.pow(2, ens.cents / 1200);
  const shape = phraseShape(notes);
  const shaped = [...notes].sort((a, b) => a.start - b.start)
    .map((n, i) => ({ ...n, start: n.start + ens.delay, dur: shape[i].dur, gain: shape[i].gain }));

  for (const note of articulate(shaped)) {
    const segs = segmentNote(note);
    if (segs.length === 0) continue;
    const specs = segs.map((s) => phoneme(s.code));
    const nSeg = segs.length;
    const i0 = Math.max(0, Math.floor(note.start * sr));
    const endT = note.start + note.dur;
    const i1 = Math.min(total, Math.ceil((endT + RELEASE) * sr));
    const f0 = 440 * Math.pow(2, (note.pitch - 69) / 12) * tune;

    y1.fill(0);
    y2.fill(0);
    let nx1 = 0, nx2 = 0, ny1 = 0, ny2 = 0;
    let p1 = 0, p2 = 0;
    const r5 = Math.exp((-Math.PI * F5_BW) / sr);
    const c5 = -r5 * r5, b5 = 2 * r5 * Math.cos((2 * Math.PI * Math.min(fmax, F5_HZ * scale)) / sr), a5 = 1 - b5 - c5;
    let phase = 0;
    let prevG = 0;
    let seg = 0;
    let bandSeg = -1;
    let dphase = f0 / sr;
    let voiceAmp = 1, noiseAmp = 0, aspAmp = 0, lvl = 1;
    let adapt = false;
    let ms = VOICE_TARGET * VOICE_TARGET; // running mean-square of the voice branch
    const agcA = 1 / (AGC_TAU * sr);

    for (let i = i0; i < i1; i++) {
      const t = i / sr;
      if ((i - i0) % BLOCK === 0) {
        while (seg < nSeg - 1 && t >= segs[seg].end) seg++;
        const cur = specs[seg];
        const prev = seg === 0 ? cur : specs[seg - 1];
        const ts = t - segs[seg].start;
        const a = seg === 0 ? 1 : Math.min(1, Math.max(0, ts / BLEND));
        formantTarget(seg === 0 ? null : prev, cur, seg < nSeg - 1 ? specs[seg + 1] : null, ts, segs[seg].end - segs[seg].start, cf);
        for (let k = 0; k < 4; k++) {
          let f = cf[k] * scale;
          if (f > fmax) f = fmax;
          if (f < 50) f = 50;
          const bw = prev.bw[k] + (cur.bw[k] - prev.bw[k]) * a;
          const r = Math.exp((-Math.PI * bw) / sr);
          const c = -r * r;
          const b = 2 * r * Math.cos((2 * Math.PI * f) / sr);
          rcc[k] = c;
          rb[k] = b;
          rc[k] = 1 - b - c;
        }
        // Amplitude targets for this segment, then a short or normal blend from the previous one.
        const stopy = cur.closure !== undefined || prev.closure !== undefined;
        const aa = seg === 0 ? 1 : Math.min(1, Math.max(0, ts / (stopy ? STOP_BLEND : BLEND)));
        let vT = cur.voice, nT = cur.noise, lT = cur.vowel ? 1 : cur.level ?? 0.5, asT = 0;
        if (cur.closure !== undefined) {
          const tc = cur.closure * (segs[seg].end - segs[seg].start);
          if (ts < tc) { nT = 0; lT = VOICE_BAR; } // closure: silence or a quiet voice bar
          else if (ts < tc + BURST) nT = cur.noise * BURST_GAIN;
          else nT = cur.noise * RELEASE_FRIC;
          if (ts < tc) vT = cur.voice; // voiceless stops have voice 0
        }
        if (prev.aspirated && ts < ASP) { vT = 0; asT = ASP_LEVEL; } // voice onset delayed
        const pv = prev.vowel ? 1 : prev.level ?? 0.5;
        voiceAmp = seg === 0 || cur.closure !== undefined || (prev.aspirated && ts < ASP + STOP_BLEND) ? vT : prev.voice + (vT - prev.voice) * aa;
        noiseAmp = seg === 0 || cur.closure !== undefined ? nT : prev.noise + (nT - prev.noise) * aa;
        lvl = cur.closure !== undefined ? lT : pv + (lT - pv) * aa;
        aspAmp = asT;
        adapt = cur.vowel && a >= 1 && asT === 0; // AGC only learns from settled vowels
        if (seg !== bandSeg) {
          const src = cur.noise > 0 ? cur : prev;
          const band = src.band ?? [(src.f[2] + src.f[3]) / 2, Math.max(500, src.f[3] - src.f[2])];
          setBand(band[0] * scale, band[1] * scale, sr);
          bandSeg = seg;
        }
        // vibrato
        const tn = t - note.start;
        const fade = Math.min(1, Math.max(0, (tn - VIB_START) / VIB_FADE));
        const cents = VIB_CENTS * fade * Math.sin(2 * Math.PI * ens.vibHz * tn);
        dphase = (cents === 0 ? f0 : f0 * Math.pow(2, cents / 1200)) / sr;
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

      const tn = t - note.start;
      const attack = tn < ATTACK ? Math.max(0, tn) / ATTACK : 1;
      // Voice (and aspiration) through the formant cascade.
      const src = voiceAmp * dg * attack;
      let x = src + aspAmp * noise;
      for (let k = 0; k < 4; k++) {
        const y = rc[k] * x + rb[k] * y1[k] + rcc[k] * y2[k];
        y2[k] = y1[k];
        y1[k] = y;
        x = y;
      }
      const y5 = a5 * src + b5 * p1 + c5 * p2;
      p2 = p1;
      p1 = y5;
      x += F5_GAIN * y5;
      if (adapt) ms += (x * x - ms) * agcA;
      x *= Math.min(10, Math.max(0.1, VOICE_TARGET / Math.sqrt(ms + 1e-12))) * lvl * note.gain; // phrase gain after the AGC
      // Frication / burst noise through the consonant's own band.
      if (noiseAmp > 0 || ny1 !== 0) {
        const yn = bq[0] * noise + bq[1] * nx2 - bq[2] * ny1 - bq[3] * ny2;
        nx2 = nx1; nx1 = noise; ny2 = ny1; ny1 = yn;
        x += yn * bq[4] * noiseAmp * NOISE_GAIN;
      }

      const env = t > endT ? Math.max(0, 1 - (t - endT) / RELEASE) : 1;
      out[i] += x * env * GAIN;
    }
  }

  for (let i = 0; i < total; i++) out[i] = Math.tanh(out[i]);
  if (opts.lofi) bandLimit(out, sr); // after the soft clip, so no new harmonics above the cutoff
  return out;
}

// "Lofi" = the Choir playback chain, fitted to the reference recording: a clean, steep
// low-pass near 4.4 kHz (8th-order Butterworth) and a gentle 260 Hz high-pass (small
// speaker). The reference has no energy above ~5 kHz and no quantisation noise floor.
const LOFI_HZ = 4400;
const LOFI_Q = [0.5098, 0.6013, 0.9, 2.5629];
const HP_HZ = 260;
const EQ_HZ = 1100; // fitted to the reference spectrum (grid search, 2.5 dB RMS error 160-4000 Hz)
const EQ_DB = -12;
const EQ_Q = 1.4;
function biquad(x: Float32Array, b0: number, b1: number, b2: number, a1: number, a2: number): void {
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const y = b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1; x1 = x[i]; y2 = y1; y1 = y;
    x[i] = y;
  }
}
function bandLimit(x: Float32Array, sr: number): void {
  let w0 = (2 * Math.PI * Math.min(LOFI_HZ, 0.45 * sr)) / sr;
  for (const q of LOFI_Q) {
    const alpha = Math.sin(w0) / (2 * q), cw = Math.cos(w0), a0 = 1 + alpha;
    biquad(x, (1 - cw) / 2 / a0, (1 - cw) / a0, (1 - cw) / 2 / a0, (-2 * cw) / a0, (1 - alpha) / a0);
  }
  w0 = (2 * Math.PI * HP_HZ) / sr;
  const alpha = Math.sin(w0) / (2 * Math.SQRT1_2), cw = Math.cos(w0), a0 = 1 + alpha;
  biquad(x, (1 + cw) / 2 / a0, -(1 + cw) / a0, (1 + cw) / 2 / a0, (-2 * cw) / a0, (1 - alpha) / a0);
  // peaking EQ (RBJ)
  w0 = (2 * Math.PI * EQ_HZ) / sr;
  const A = Math.pow(10, EQ_DB / 40), al = Math.sin(w0) / (2 * EQ_Q), c = Math.cos(w0), p0 = 1 + al / A;
  biquad(x, (1 + al * A) / p0, (-2 * c) / p0, (1 - al * A) / p0, (-2 * c) / p0, (1 - al / A) / p0);
}
