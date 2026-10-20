import { describe, it, expect } from 'vitest';
import { renderVoice, phraseShape, ensemble, formantTarget } from '../src/synth';
import { phoneme } from '../src/phonemes';
import type { Note } from '../src/types';

const SR = 22050;
const aa = (start: number, dur: number): Note => ({ pitch: 57, start, dur, phonemes: ['AA'] });
const seq = (durs: number[], gap = 0) => { let t = 0; return durs.map((d) => { const n = aa(t, d); t += d + gap; return n; }); };
function rms(b: Float32Array, t0: number, t1: number): number {
  let s = 0; const i0 = Math.round(t0 * SR), i1 = Math.round(t1 * SR);
  for (let i = i0; i < i1; i++) s += b[i] * b[i];
  return Math.sqrt(s / (i1 - i0));
}
const db = (a: number, b: number) => 20 * Math.log10(a / b);

describe('phraseShape', () => {
  it('arc + accent + breath on a 4-note phrase ending on a long note, then a 2-note phrase', () => {
    const r = phraseShape(seq([0.5, 0.5, 0.5, 1.5, 0.5, 0.5]));
    const g = r.map((x) => x.gain), d = r.map((x) => x.dur);
    expect(g[0]).toBeCloseTo(0.85 + 0.15 * (0.25 / 3 / 0.6), 4);
    expect(g[1]).toBeCloseTo(0.85 + 0.15 * (0.75 / 3 / 0.6), 4);
    expect(g[3]).toBeCloseTo((1 - 0.2 * (0.75 - 0.6) / 0.4) * 1.12, 4); // long note: arc * max accent
    expect(d).toEqual([0.5, 0.5, 0.5, 1.5 - 0.12, 0.5, 0.5]); // breath before the next phrase; last note untouched
  });
  it('a rest of >= 0.1 s ends a phrase without shortening the note', () => {
    const r = phraseShape(seq([0.5, 0.5, 0.5], 0.2));
    expect(r.map((x) => x.dur)).toEqual([0.5, 0.5, 0.5]);
    for (const x of r) expect(x.gain).toBeCloseTo(0.85 + 0.15 * (0.5 / 0.6), 4); // each note is its own phrase
  });
  it('breath never shortens below 50%', () => {
    const r = phraseShape([aa(0, 0.1), aa(0.1, 0.2), aa(0.3, 0.1)]);
    expect(r[1].dur).toBeCloseTo(0.1, 6);
  });
  it('short notes get a slight de-accent (x 0.88 at half the median)', () => {
    const r = phraseShape(seq([1, 1, 0.5], 0.2));
    expect(r[2].gain / r[0].gain).toBeCloseTo(0.88, 4);
  });
});

describe('ensemble', () => {
  it('voice undefined is neutral', () => expect(ensemble(undefined)).toEqual({ cents: 0, delay: 0, vibHz: 6 }));
  it('8 dolls: small, distinct offsets', () => {
    const e = [0, 1, 2, 3, 4, 5, 6, 7].map(ensemble);
    for (const x of e) {
      expect(Math.abs(x.cents)).toBeLessThanOrEqual(5);
      expect(x.delay >= 0 && x.delay <= 0.012).toBe(true);
      expect(Math.abs(x.vibHz - 6)).toBeLessThanOrEqual(0.2 + 1e-9);
    }
    expect(new Set(e.map((x) => JSON.stringify(x))).size).toBe(8);
  });
});

describe('formantTarget (anticipatory coarticulation)', () => {
  const A = phoneme('AA'), N = phoneme('N'), IY = phoneme('IY');
  it('last 40 ms of a vowel before a consonant moves 40% toward it', () => {
    const end = formantTarget(null, A, N, 0.5, 0.5);
    for (let k = 0; k < 3; k++) expect(end[k]).toBeCloseTo(A.f[k] + 0.4 * (N.f[k] - A.f[k]), 6);
    expect(end[3]).toBe(A.f[3]);
    const before = formantTarget(null, A, N, 0.45, 0.5);
    expect([...before]).toEqual(A.f);
  });
  it('no anticipation before a vowel or at the end of the note', () => {
    expect([...formantTarget(null, A, IY, 0.5, 0.5)]).toEqual(A.f);
    expect([...formantTarget(null, A, null, 0.5, 0.5)]).toEqual(A.f);
  });
  it('blends in from the previous segment over 30 ms', () => {
    const t = formantTarget(N, A, null, 0.015, 0.5);
    expect(t[1]).toBeCloseTo(N.f[1] + 0.5 * (A.f[1] - N.f[1]), 6);
  });
});

describe('renderVoice', () => {
  const opts = { sampleRate: SR, lofi: false, formantScale: 1 };
  function f0(b: Float32Array, t: number): number {
    const i0 = Math.round(t * SR), n = 2048;
    const r = (lag: number) => { let xy = 0, xx = 0, yy = 0; for (let k = 0; k < n; k++) { const x = b[i0 + k], y = b[i0 + k + lag]; xy += x * y; xx += x * x; yy += y * y; } return xy / Math.sqrt(xx * yy + 1e-20); };
    let best = -1, lag0 = 0;
    for (let lag = 60; lag < 160; lag++) { const v = r(lag); if (v > best) { best = v; lag0 = lag; } }
    const a = r(lag0 - 1), c = r(lag0 + 1);
    return SR / (lag0 + (a - c) / (2 * (a - 2 * best + c)));
  }
  it('voice 3 is pitch-shifted by its ensemble cents (+-1 cent)', () => {
    const n = [aa(0, 0.5)];
    const base = renderVoice(n, { ...opts, duration: 0.6 }), v3 = renderVoice(n, { ...opts, duration: 0.6, voice: 3 });
    expect(1200 * Math.log2(f0(v3, 0.2) / f0(base, 0.2))).toBeCloseTo(ensemble(3).cents, 0);
  });
  it('breath: >= 6 dB dip just before the next phrase', () => {
    const b = renderVoice(seq([0.5, 0.5, 0.5, 1.5, 0.5]), { ...opts, duration: 3.7 });
    expect(db(rms(b, 2.94, 2.99), rms(b, 2.5, 2.8))).toBeLessThanOrEqual(-6);
  });
  it('phrase arc: last note quieter than the middle one (>= 0.8 dB)', () => {
    const b = renderVoice(seq([0.5, 0.5, 0.5, 0.5, 0.5]), { ...opts, duration: 2.7 });
    expect(db(rms(b, 2.1, 2.4), rms(b, 1.1, 1.4))).toBeLessThanOrEqual(-0.8);
  });
});
