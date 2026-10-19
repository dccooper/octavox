import { describe, it, expect } from 'vitest';
import { renderVoice } from '../src/synth';
import { phoneme, segmentNote } from '../src/phonemes';
import type { Note } from '../src/types';

// Acceptance tests for docs/features/crisp-consonants.md, using the real phoneme table.
const SR = 22050;
const PITCH = 57; // A3, 220 Hz

function render(phonemes: string[], lofi = false): { buf: Float32Array; note: Note } {
  const note: Note = { pitch: PITCH, start: 0, dur: 1, phonemes };
  return { buf: renderVoice([note], { sampleRate: SR, duration: 1.2, lofi, formantScale: 1 }), note };
}

function rms(b: Float32Array, t0: number, t1: number): number {
  const i0 = Math.round(t0 * SR), i1 = Math.round(t1 * SR);
  let s = 0;
  for (let i = i0; i < i1; i++) s += b[i] * b[i];
  return Math.sqrt(s / Math.max(1, i1 - i0));
}

function peak(b: Float32Array, t0: number, t1: number): number {
  let p = 0;
  for (let i = Math.round(t0 * SR); i < Math.round(t1 * SR); i++) p = Math.max(p, Math.abs(b[i]));
  return p;
}

const db = (a: number, ref: number) => 20 * Math.log10(a / ref);

// Power-weighted mean frequency over a window (naive DFT, 50 Hz steps).
function centroid(b: Float32Array, t0: number, t1: number): number {
  const i0 = Math.round(t0 * SR), n = Math.round((t1 - t0) * SR);
  let num = 0, den = 0;
  for (let f = 50; f < SR / 2; f += 50) {
    let re = 0, im = 0;
    for (let k = 0; k < n; k++) {
      const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * k) / (n - 1));
      const a = (2 * Math.PI * f * k) / SR;
      re += b[i0 + k] * w * Math.cos(a);
      im -= b[i0 + k] * w * Math.sin(a);
    }
    const p = re * re + im * im;
    num += f * p;
    den += p;
  }
  return num / den;
}

// Normalised autocorrelation peak around the f0 period (periodicity, 0..1).
function periodicity(b: Float32Array, t0: number, t1: number): number {
  const i0 = Math.round(t0 * SR), n = Math.round((t1 - t0) * SR);
  const period = SR / (440 * Math.pow(2, (PITCH - 69) / 12));
  let best = 0;
  for (let lag = Math.floor(period * 0.93); lag <= Math.ceil(period * 1.07); lag++) {
    let xy = 0, xx = 0, yy = 0;
    for (let k = 0; k + lag < n; k++) {
      const x = b[i0 + k], y = b[i0 + k + lag];
      xy += x * y; xx += x * x; yy += y * y;
    }
    best = Math.max(best, xy / Math.sqrt(xx * yy + 1e-20));
  }
  return best;
}

// Segment [start,end] of the consonant at index 1 of [V, C, V] and the closure end time.
function stopTimes(note: Note) {
  const segs = segmentNote(note);
  const c = segs[1], v = segs[2];
  const closure = phoneme(c.code).closure ?? 0;
  return { c, v, closureEnd: c.start + closure * (c.end - c.start) };
}

const vowelRms = (b: Float32Array) => rms(b, 0.15, 0.35);

describe('crisp consonants', () => {
  it.each(['P', 'T', 'K'])('closure: %s has >= 30 ms at <= -30 dB', (code) => {
    const { buf, note } = render(['AA', code, 'AA']);
    const { closureEnd } = stopTimes(note);
    expect(phoneme(code).closure).toBeGreaterThan(0);
    expect(db(rms(buf, closureEnd - 0.03, closureEnd), vowelRms(buf))).toBeLessThanOrEqual(-30);
  });

  it('burst by place: centroid P < K < T, T >= 1.5x P', () => {
    const c = (code: string) => {
      const { buf, note } = render(['AA', code, 'AA']);
      const { closureEnd } = stopTimes(note);
      return centroid(buf, closureEnd, closureEnd + 0.015);
    };
    const p = c('P'), k = c('K'), t = c('T');
    expect(p).toBeLessThan(k);
    expect(k).toBeLessThan(t);
    expect(t).toBeGreaterThanOrEqual(1.5 * p);
  });

  it.each(['P', 'T', 'K'])('aspiration: vowel after %s starts unvoiced', (code) => {
    const { buf, note } = render(['AA', code, 'AA']);
    const { v } = stopTimes(note);
    expect(periodicity(buf, v.start, v.start + 0.02)).toBeLessThan(0.5);
  });

  it.each(['B', 'D', 'G'])('voiced stop: vowel after %s is voiced within 10 ms', (code) => {
    const { buf, note } = render(['AA', code, 'AA']);
    const { v } = stopTimes(note);
    expect(periodicity(buf, v.start + 0.01, v.start + 0.04)).toBeGreaterThan(0.5);
  });

  it.each(['D', 'S', 'N'])('no onset blip: vowel after %s peaks <= 1.2x steady', (code) => {
    const { buf, note } = render(['AA', code, 'AA']);
    const { v } = stopTimes(note);
    expect(peak(buf, v.start, v.start + 0.03)).toBeLessThanOrEqual(1.2 * peak(buf, 0.75, 0.95));
  });

  it('nasal dip: N sits -20..-8 dB and is dark (centroid < 1000 Hz)', () => {
    const { buf, note } = render(['AA', 'N', 'AA']);
    const { c } = stopTimes(note);
    const level = db(rms(buf, c.start + 0.015, c.end - 0.01), vowelRms(buf));
    expect(level).toBeLessThanOrEqual(-8);
    expect(level).toBeGreaterThanOrEqual(-20);
    expect(centroid(buf, c.start + 0.015, c.end - 0.01)).toBeLessThan(1000);
  });

  it('sharp onset: word-initial S is not faded in', () => {
    const { buf } = render(['S', 'AA']);
    expect(rms(buf, 0, 0.01)).toBeGreaterThanOrEqual(0.7 * rms(buf, 0.03, 0.05));
  });

  it('lofi is a clean ~5 kHz band-limit (matches the Choir reference): >6 kHz energy <= -40 dB', () => {
    const { buf } = render(['S', 'AA', 'T', 'IY'], true);
    const n = 4096, i0 = Math.round(0.02 * SR);
    let hi = 0, all = 0;
    for (let f = 50; f < SR / 2; f += 50) {
      let re = 0, im = 0;
      for (let k = 0; k < n; k++) {
        const a = (2 * Math.PI * f * k) / SR;
        const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * k) / (n - 1)); // Hann: no leakage
        re += buf[i0 + k] * w * Math.cos(a);
        im -= buf[i0 + k] * w * Math.sin(a);
      }
      const p = re * re + im * im;
      all += p;
      if (f > 6000) hi += p;
    }
    expect(db(Math.sqrt(hi), Math.sqrt(all))).toBeLessThanOrEqual(-40);
  });

  it('lofi keeps the cues: closure <= -30 dB and P < T burst order', () => {
    const t = render(['AA', 'T', 'AA'], true), p = render(['AA', 'P', 'AA'], true);
    const tt = stopTimes(t.note), pt = stopTimes(p.note);
    expect(db(rms(t.buf, tt.closureEnd - 0.03, tt.closureEnd), vowelRms(t.buf))).toBeLessThanOrEqual(-30);
    expect(centroid(p.buf, pt.closureEnd, pt.closureEnd + 0.015)).toBeLessThan(
      centroid(t.buf, tt.closureEnd, tt.closureEnd + 0.015),
    );
  });
});
