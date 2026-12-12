import { describe, it, expect } from 'vitest';
import { renderVoice, formantsAt, formantTarget, ensemble, vibratoCents, REVERB_T60 } from '../src/synth';
import { phoneme, PHONEMES, VOWEL_F3, VOWEL_F4 } from '../src/phonemes';
import type { Note } from '../src/types';

// Acceptance tests for docs/features/choir-match-2.md (sections 2-4).
const SR = 22050;
const render = (notes: Note[], dur: number, extra: Record<string, unknown> = {}) =>
  renderVoice(notes, { sampleRate: SR, duration: dur, lofi: false, formantScale: 1, ...extra });

// Autocorrelation pitch track (as in consonants.test.ts).
function f0At(b: Float32Array, t: number): number {
  const i0 = Math.round(t * SR), n = 1024;
  const r = (lag: number) => { let xy = 0, xx = 0, yy = 0; for (let k = 0; k < n; k++) { const x = b[i0 + k], y = b[i0 + k + lag]; xy += x * y; xx += x * x; yy += y * y; } return xy / Math.sqrt(xx * yy + 1e-20); };
  let bestLag = 0, best = -1;
  for (let lag = 40; lag < 70; lag++) { const v = r(lag); if (v > best) { best = v; bestLag = lag; } }
  const a = r(bestLag - 1), c = r(bestLag + 1), d = (a - c) / (2 * (a - 2 * best + c));
  return SR / (bestLag + d);
}
const track = (b: Float32Array, t0: number, t1: number, step = 0.01) => {
  const out: { t: number; c: number }[] = [];
  for (let t = t0; t < t1; t += step) out.push({ t, c: 1200 * Math.log2(f0At(b, t) / 440) });
  return out;
};
const halfSpread = (tr: { c: number }[]) => (Math.max(...tr.map((p) => p.c)) - Math.min(...tr.map((p) => p.c))) / 2;

const GOLD_SS = 353.8702405; // dry voice checksum; re-pin whenever the voice itself is refitted (last: chimera ideas: consonant lengths, leads, open quotient)

describe('vibrato (measured from videos)', () => {
  const note = (dur: number): Note => ({ pitch: 69, start: 0, dur, phonemes: ['AA'] });

  it('rate is 6.0 +- 0.25 Hz on a 3 s A4 note', () => {
    const tr = track(render([note(3)], 3.1), 1.4, 2.9);
    const mean = tr.reduce((s, p) => s + p.c, 0) / tr.length;
    let best = 0, bestHz = 0;
    for (let hz = 4; hz <= 8; hz += 0.05) {
      let re = 0, im = 0;
      for (const p of tr) { re += (p.c - mean) * Math.cos(2 * Math.PI * hz * p.t); im += (p.c - mean) * Math.sin(2 * Math.PI * hz * p.t); }
      if (re * re + im * im > best) { best = re * re + im * im; bestHz = hz; }
    }
    expect(Math.abs(bestHz - 6)).toBeLessThanOrEqual(0.25);
  });

  it('per-doll rates stay within +-0.2 Hz of 6.0 and ensemble() neutral rate is 6.0', () => {
    expect(ensemble(undefined).vibHz).toBe(6);
    for (let i = 0; i < 8; i++) expect(Math.abs(ensemble(i).vibHz - 6)).toBeLessThanOrEqual(0.2);
  });

  it('depth curve: 15 cents up to 1.5 s, linear to 40 cents at 3 s, flat beyond', () => {
    expect(vibratoCents(0.5)).toBe(15);
    expect(vibratoCents(1.5)).toBe(15);
    expect(vibratoCents(2.25)).toBeCloseTo(27.5, 9);
    expect(vibratoCents(3)).toBe(40);
    expect(vibratoCents(6)).toBe(40);
  });

  it('1.5 s note: peak-to-centre depth 15 +- 5 cents', () => {
    expect(Math.abs(halfSpread(track(render([note(1.5)], 1.6), 1.15, 1.4)) - 15)).toBeLessThanOrEqual(5);
  });

  it('3 s note: peak-to-centre depth 40 +- 8 cents', () => {
    expect(Math.abs(halfSpread(track(render([note(3)], 3.1), 1.5, 2.9)) - 40)).toBeLessThanOrEqual(8);
  });
});

describe('voicing attack', () => {
  // RMS envelope over 20 ms windows; time (ms) at which it first reaches 90% of the settled level.
  function t90(b: Float32Array): number {
    const win = Math.round(0.02 * SR), env: number[] = [];
    for (let i = 0; i + win < 0.6 * SR; i += 11) { let s = 0; for (let k = 0; k < win; k++) s += b[i + k] ** 2; env.push(Math.sqrt(s / win)); }
    const settled = env.slice(Math.round((0.4 * SR) / 11)).reduce((a, x) => a + x, 0) / env.slice(Math.round((0.4 * SR) / 11)).length;
    const k = env.findIndex((e) => e >= 0.9 * settled);
    return ((k * 11 + win / 2) / SR) * 1000;
  }
  it('AA reaches 90% of its settled level between 55 and 85 ms', () => {
    const t = t90(render([{ pitch: 57, start: 0, dur: 1, phonemes: ['AA'] }], 1.2, { reverb: false })); // dry: the tail would fill the envelope
    expect(t).toBeGreaterThanOrEqual(55);
    expect(t).toBeLessThanOrEqual(85);
  });
  it('frication noise still starts at full level (first 20 ms vs 40-70 ms)', () => {
    const b = render([{ pitch: 57, start: 0, dur: 1, phonemes: ['SH', 'AA'] }], 1.2);
    const rms = (t0: number, t1: number) => { let s = 0; const i0 = Math.round(t0 * SR), i1 = Math.round(t1 * SR); for (let i = i0; i < i1; i++) s += b[i] ** 2; return Math.sqrt(s / (i1 - i0)); };
    expect(rms(0.002, 0.022)).toBeGreaterThan(0.7 * rms(0.04, 0.07));
  });
});

describe('diphthong glide timing', () => {
  const ay = phoneme('AY');
  it('formants of AY on a 1 s note are unchanged before 0.5 s', () => {
    for (let i = 0; i <= 50; i++) expect([...formantsAt(ay, i / 100, 1)]).toEqual(ay.f);
    for (let i = 10; i <= 50; i++) expect([...formantTarget(null, ay, null, i / 100, 1)]).toEqual(ay.f);
  });
  it('then glides over 0.15 s, 75% of the way', () => {
    expect(formantsAt(ay, 0.65, 1)[1]).toBeCloseTo(ay.f[1] + 0.75 * (ay.glide![1] - ay.f[1]), 6);
    expect(formantsAt(ay, 0.575, 1)[1]).toBeCloseTo(ay.f[1] + 0.375 * (ay.glide![1] - ay.f[1]), 6);
  });
});

describe('reverb (per voice, before the lofi band-limit)', () => {
  const short: Note = { pitch: 57, start: 0.1, dur: 0.06, phonemes: ['AA'] };
  const winEnergy = (b: Float32Array, t0: number) => {
    let s = 0;
    for (let i = Math.round(t0 * SR); i < Math.round((t0 + 0.05) * SR); i++) s += b[i] ** 2;
    return s;
  };

  it('off (reverb: false) is identical to the dry voice: nothing after the release, pinned checksum', () => {
    const b = render([short], 3, { reverb: false });
    for (let i = Math.round(0.3 * SR); i < b.length; i++) expect(b[i]).toBe(0);
    // Same notes as before the reverb existed (lofi on, doll 3): sum of squares is pinned.
    const g = render([{ pitch: 57, start: 0.1, dur: 1, phonemes: ['AA'] }, { pitch: 64, start: 1.2, dur: 0.8, phonemes: ['S', 'EH'] }], 2.5, { lofi: true, voice: 3, reverb: false });
    let q = 0;
    for (const x of g) q += x * x;
    expect(Math.abs(q / GOLD_SS - 1)).toBeLessThan(1e-9);
  });

  it('is on by default', () => {
    const a = render([short], 1), b = render([short], 1, { reverb: true });
    expect([...a]).toEqual([...b]);
    expect(winEnergy(a, 0.4)).toBeGreaterThan(0);
  });

  it('an impulse-like note leaves a tail that decays monotonically (50 ms windows) to -60 dB within 2x the decay time', () => {
    const b = render([short], 3, { reverb: true });
    const win: number[] = [];
    for (let t = 0.05; t + 0.05 <= 3; t += 0.05) win.push(winEnergy(b, t));
    const pk = win.indexOf(Math.max(...win));
    for (let k = pk + 1; k < win.length; k++) expect(win[k]).toBeLessThanOrEqual(win[k - 1]);
    const tPeak = 0.05 + pk * 0.05;
    const k60 = win.findIndex((e, k) => k > pk && 10 * Math.log10(e / win[pk]) <= -60);
    expect(k60).toBeGreaterThan(pk);
    expect(0.05 + k60 * 0.05 - tPeak).toBeLessThanOrEqual(2 * REVERB_T60);
  });

  it('output stays finite and within +-1 on a loud sustained chorus', () => {
    const notes: Note[] = [];
    for (let i = 0; i < 40; i++) notes.push({ pitch: 40 + (i % 5) * 2, start: i * 0.25, dur: 0.25, phonemes: i % 3 ? ['AA'] : ['S', 'AA'] });
    for (const lofi of [false, true]) {
      const b = render(notes, 11, { lofi, reverb: true });
      let m = 0;
      for (const x of b) { expect(Number.isFinite(x)).toBe(true); m = Math.max(m, Math.abs(x)); }
      expect(m).toBeLessThanOrEqual(1);
    }
  });
});

describe('upper formants (shared by every vowel)', () => {
  const vowels = Object.entries(PHONEMES).filter(([, p]) => p.vowel);
  it('shared F3 and F4 sit near the measured Choir peaks (2.78 and 3.7 kHz)', () => {
    expect(Math.abs(VOWEL_F3 - 2780)).toBeLessThanOrEqual(150);
    expect(Math.abs(VOWEL_F4 - 3700)).toBeLessThanOrEqual(200);
  });
  it.each(vowels.map(([code]) => [code]))('%s: F3 and F4 equal the shared constants (ER keeps its low F3)', (code) => {
    const p = phoneme(code);
    if (code === 'ER') expect(p.f[2]).toBeLessThan(2000); else expect(p.f[2]).toBe(VOWEL_F3);
    expect(p.f[3]).toBe(VOWEL_F4);
  });
  it('diphthong glide targets use the shared F3 and F4 too', () => {
    const glides = vowels.filter(([, p]) => p.glide);
    expect(glides.length).toBeGreaterThan(0);
    for (const [, p] of glides) { expect(p.glide![2]).toBe(VOWEL_F3); expect(p.glide![3]).toBe(VOWEL_F4); }
  });
  it('consonants keep their own values', () => {
    expect(phoneme('S').f[2]).toBe(5000);
    expect(phoneme('SH').f[2]).toBe(3000);
    expect(phoneme('N').f[3]).toBe(3400);
  });
});
