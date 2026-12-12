// Offline tuning measure: renders a song like the UI and compares 1/3-octave band levels with a reference WAV.
// usage: npx tsx tools/measure.ts [song.mid] [ref.wav]
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { parseMidi } from '../src/midi';
import { allocate, DOLLS } from '../src/choir';
import { renderVoice, REVERB_T60 } from '../src/synth';
import { MASTER_GAIN } from '../src/player';
import type { Song } from '../src/types';

const UI_SR = 22050; // the UI's sample rate
const FRAME = 4096;
const FLOOR_DB = -120; // keeps silence finite in JSON
export const BAND_CENTRES = [160, 200, 250, 315, 400, 500, 630, 800, 1000, 1250, 1600, 2000, 2500, 3150, 4000, 5000];
const I2K = BAND_CENTRES.indexOf(2000);
const ABOVE_HZ = 5500;

export function readWav(bytes: Uint8Array): { sampleRate: number; samples: Float32Array } {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = (o: number) => String.fromCharCode(...bytes.subarray(o, o + 4));
  if (bytes.length < 12 || tag(0) !== 'RIFF' || tag(8) !== 'WAVE') throw new Error('not a RIFF/WAVE file');
  let fmt: { format: number; ch: number; rate: number; bits: number } | null = null;
  let o = 12;
  while (o + 8 <= bytes.length) {
    const id = tag(o);
    const size = v.getUint32(o + 4, true);
    const body = o + 8;
    if (id === 'fmt ') {
      let format = v.getUint16(body, true);
      const bits = v.getUint16(body + 14, true);
      if (format === 0xfffe && size >= 26) format = v.getUint16(body + 24, true); // extensible: sub-format code
      fmt = { format, ch: v.getUint16(body + 2, true), rate: v.getUint32(body + 4, true), bits };
    } else if (id === 'data') {
      if (!fmt) throw new Error('WAV: data chunk before fmt chunk');
      const { format, ch, rate, bits } = fmt;
      const isFloat = format === 3 && bits === 32;
      if (!(format === 1 && (bits === 8 || bits === 16)) && !isFloat) throw new Error(`WAV: unsupported format (${bits}-bit, tag ${format}); only 8/16-bit PCM and 32-bit float`);
      if (ch < 1) throw new Error('WAV: no channels');
      const len = Math.min(size, bytes.length - body);
      const bps = bits / 8;
      const frames = Math.floor(len / (bps * ch));
      const out = new Float32Array(frames);
      for (let i = 0; i < frames; i++) {
        let sum = 0;
        for (let c = 0; c < ch; c++) {
          const p = body + (i * ch + c) * bps;
          sum += isFloat ? v.getFloat32(p, true) : bits === 16 ? v.getInt16(p, true) / 32768 : (v.getUint8(p) - 128) / 128;
        }
        out[i] = sum / ch;
      }
      return { sampleRate: rate, samples: out };
    }
    o = body + size + (size & 1);
  }
  throw new Error(fmt ? 'WAV: no data chunk' : 'WAV: no fmt chunk');
}

function fft(re: Float64Array, im: Float64Array): void {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    for (let i = 0; i < n; i += len) {
      for (let k = 0; k < len / 2; k++) {
        const wr = Math.cos(ang * k), wi = Math.sin(ang * k);
        const a = i + k, b = a + len / 2;
        const xr = re[b] * wr - im[b] * wi, xi = re[b] * wi + im[b] * wr;
        re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi;
      }
    }
  }
}

/** Mean power per FFT bin over Hann frames (hop = half a frame; one zero-padded frame if shorter). */
function meanPower(x: Float32Array): Float64Array {
  const acc = new Float64Array(FRAME / 2 + 1);
  const win = Float64Array.from({ length: FRAME }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / FRAME));
  const re = new Float64Array(FRAME), im = new Float64Array(FRAME);
  let frames = 0;
  for (let s = 0; s === 0 || s + FRAME <= x.length; s += FRAME / 2) {
    for (let i = 0; i < FRAME; i++) { re[i] = (s + i < x.length ? x[s + i] : 0) * win[i]; im[i] = 0; }
    fft(re, im);
    for (let k = 0; k <= FRAME / 2; k++) acc[k] += re[k] * re[k] + im[k] * im[k];
    frames++;
  }
  for (let k = 0; k < acc.length; k++) acc[k] /= frames;
  return acc;
}

const db = (p: number, total: number) => (p > 0 && total > 0 ? Math.max(FLOOR_DB, 10 * Math.log10(p / total)) : FLOOR_DB);

function bandPowers(x: Float32Array, sr: number): { bands: number[]; total: number; above: number } {
  const pw = meanPower(x);
  const hz = sr / FRAME;
  const edge = 2 ** (1 / 6);
  const bands = BAND_CENTRES.map((c) => {
    let s = 0;
    for (let k = 0; k < pw.length; k++) if (k * hz >= c / edge && k * hz < c * edge) s += pw[k];
    return s;
  });
  let total = 0, above = 0;
  for (let k = 1; k < pw.length; k++) { total += pw[k]; if (k * hz >= ABOVE_HZ) above += pw[k]; }
  return { bands, total, above };
}

/** dB of each 1/3-octave band (160-5000 Hz) relative to the summed band power, floored at -120. */
export function bandLevels(x: Float32Array, sr: number): number[] {
  const { bands } = bandPowers(x, sr);
  const sum = bands.reduce((a, b) => a + b, 0);
  return bands.map((p) => db(p, sum));
}

export function bandError(ours: number[], ref: number[]): { rms: number; perBand: number[] } {
  const perBand = ours.map((v, i) => v - ref[i]);
  const rms = Math.sqrt(perBand.reduce((a, d) => a + d * d, 0) / Math.max(1, perBand.length));
  return { rms, perBand };
}

/** The UI's mix: one voice per doll, lofi on, reverb tail added, scaled by MASTER_GAIN. */
export function renderMix(song: Song, sr: number): Float32Array {
  const alloc = allocate(song);
  const duration = song.duration + REVERB_T60;
  let mix = new Float32Array(0);
  DOLLS.forEach((d, voice) => {
    const buf = renderVoice(alloc[d.name] ?? [], { sampleRate: sr, duration, lofi: true, formantScale: d.formantScale, voice });
    if (buf.length > mix.length) { const m = new Float32Array(buf.length); m.set(mix); mix = m; }
    for (let i = 0; i < buf.length; i++) mix[i] += buf[i] * MASTER_GAIN;
  });
  return mix;
}

function main(): void {
  const [midFile = 'songs/silent-night.mid', refFile = 'choir_sample_silent_night.wav'] = process.argv.slice(2);
  try {
    const ours = renderMix(parseMidi(new Uint8Array(readFileSync(midFile))), UI_SR);
    const ref = readWav(new Uint8Array(readFileSync(refFile)));
    const a = bandLevels(ours, UI_SR), b = bandLevels(ref.samples, ref.sampleRate);
    const err = bandError(a, b);
    const r4 = (x: number) => Math.round(x * 100) / 100;
    const above = (x: Float32Array, sr: number) => { const p = bandPowers(x, sr); return db(p.above, p.total); };
    let peak = 0;
    for (const s of ours) peak = Math.max(peak, Math.abs(s));
    console.log(JSON.stringify({
      ours: a.map(r4), ref: b.map(r4), rms: r4(err.rms), err2k: r4(err.perBand[I2K]),
      above5k: { ours: r4(above(ours, UI_SR)), ref: r4(above(ref.samples, ref.sampleRate)) }, peak: r4(peak),
    }));
  } catch (e) {
    process.stderr.write(`measure: ${(e as Error).message}\n`);
    process.exit(1);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
