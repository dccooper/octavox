import { describe, it, expect } from 'vitest';
import { renderVoice, formantsAt } from '../src/synth';
import { phoneme, segmentNote } from '../src/phonemes';
import type { Note } from '../src/types';

// Acceptance tests for docs/features/crisp-consonants.md, using the real phoneme table.
const SR = 22050;
const PITCH = 57; // A3, 220 Hz

function render(phonemes: string[], lofi = false): { buf: Float32Array; note: Note } {
  const note: Note = { pitch: PITCH, start: 0, dur: 1, phonemes };
  return { buf: renderVoice([note], { sampleRate: SR, duration: 1.2, lofi, formantScale: 1, reverb: false }), note }; // dry: the reverb tail would fill closures (see choir-match-2.test.ts)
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

  // crisp S Z T D skip the low-pass by design (docs/features/crisp-sibilants.md)
  it('lofi is a clean ~5 kHz band-limit for non-crisp sounds: >6 kHz energy <= -40 dB', () => {
    const { buf } = render(['SH', 'AA', 'K', 'IY'], true);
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

// Diphthongs glide (Choir reference shows ~0.2 s F2 glides inside "night", "holy").
function bandCentroid(b: Float32Array, t0: number, t1: number, lo: number, hi: number): number {
  const i0 = Math.round(t0 * SR), n = Math.round((t1 - t0) * SR);
  let num = 0, den = 0;
  for (let f = lo; f <= hi; f += 25) {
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

describe('diphthongs', () => {
  it.each([
    ['AY', 400], // AA -> IH: F2 rises
    ['EY', 150], // EH -> IY: F2 rises a little
    ['OY', 400], // AO -> IH: F2 rises
  ])('%s: F2 region rises by >= %d Hz from early to late in the note', (code, rise) => {
    const note: Note = { pitch: 45, start: 0, dur: 1, phonemes: [code as string] };
    const b = renderVoice([note], { sampleRate: SR, duration: 1.1, lofi: false, formantScale: 1, reverb: false });
    const early = bandCentroid(b, 0.1, 0.25, 700, 3000), late = bandCentroid(b, 0.8, 0.95, 700, 3000);
    expect(late - early).toBeGreaterThanOrEqual(rise as number);
  });

  it.each([['AW'], ['OW']])('%s: F2 target falls (rounding) by >= 150 Hz across the glide', (code) => {
    const spec = phoneme(code);
    const early = formantsAt(spec, 0.1, 1)[1], late = formantsAt(spec, 0.9, 1)[1];
    expect(late).toBeLessThanOrEqual(early - 150);
  });

  it('formantsAt: glide starts at 50% of the vowel, lasts <= 0.15 s (<= 40% of a short vowel), goes 75% of the way', () => {
    const ay = phoneme('AY');
    const at = (frac: number) => ay.f[1] + frac * (ay.glide![1] - ay.f[1]);
    expect(formantsAt(ay, 0.45, 1)[1]).toBe(ay.f[1]);
    expect(formantsAt(ay, 0.65, 1)[1]).toBeCloseTo(at(0.75)); // softened: Choir reference 2 kHz band
    expect(formantsAt(ay, 0.1 + 0.04, 0.2)[1]).toBeCloseTo(at(0.375)); // starts 0.1, lasts 0.08
    expect(formantsAt(phoneme('AA'), 0.9, 1)[1]).toBe(phoneme('AA').f[1]);
  });

  it('monophthong AA stays put (|late - early| < 60 Hz)', () => {
    const note: Note = { pitch: 45, start: 0, dur: 1, phonemes: ['AA'] };
    const b = renderVoice([note], { sampleRate: SR, duration: 1.1, lofi: false, formantScale: 1, reverb: false });
    expect(Math.abs(bandCentroid(b, 0.8, 0.95, 700, 3000) - bandCentroid(b, 0.1, 0.25, 700, 3000))).toBeLessThan(60);
  });
});

// Choir reference: straight tone at first, vibrato only on long notes (~1 s in).
function f0At(b: Float32Array, t: number): number {
  const i0 = Math.round(t * SR), n = 1024;
  let bestLag = 0, best = -1;
  for (let lag = 40; lag < 400; lag++) {
    let xy = 0, xx = 0, yy = 0;
    for (let k = 0; k < n; k++) { const x = b[i0 + k], y = b[i0 + k + lag]; xy += x * y; xx += x * x; yy += y * y; }
    const r = xy / Math.sqrt(xx * yy + 1e-20);
    if (r > best) { best = r; bestLag = lag; }
  }
  // parabolic refinement
  const r = (lag: number) => { let xy = 0, xx = 0, yy = 0; for (let k = 0; k < n; k++) { const x = b[i0 + k], y = b[i0 + k + lag]; xy += x * y; xx += x * x; yy += y * y; } return xy / Math.sqrt(xx * yy + 1e-20); };
  const a = r(bestLag - 1), c = r(bestLag + 1), d = (a - c) / (2 * (a - 2 * best + c));
  return SR / (bestLag + d);
}
const cents = (a: number, b: number) => 1200 * Math.log2(a / b);

describe('vibrato', () => {
  const note: Note = { pitch: 57, start: 0, dur: 3, phonemes: ['AA'] };
  const b = renderVoice([note], { sampleRate: SR, duration: 3.1, lofi: false, formantScale: 1 });
  const spread = (t0: number, t1: number) => {
    const f: number[] = [];
    for (let t = t0; t < t1; t += 0.02) f.push(f0At(b, t));
    return cents(Math.max(...f), Math.min(...f));
  };
  it('straight tone for the first 0.55 s (< 6 cents spread)', () => expect(spread(0.05, 0.55)).toBeLessThan(6));
  it('vibrato present on a long note after 1.2 s (> 60 cents peak-to-peak; 40 cents deep at 3 s)', () => expect(spread(1.2, 2.4)).toBeGreaterThan(60));
});

// Choir reference: syllables that start with a consonant are detached by a short gap
// (fits the reference's level dynamics: 40 ms gives 10.1 dB vs 10.3 dB 10-90% spread).
describe('articulation gaps', () => {
  const two = (second: string[]) => renderVoice(
    [{ pitch: 57, start: 0, dur: 1, phonemes: ['AA'] }, { pitch: 57, start: 1, dur: 1, phonemes: second }],
    { sampleRate: SR, duration: 2.2, lofi: false, formantScale: 1 },
  );
  it('a note before a consonant-onset note ends ~40 ms early (>= 6 dB dip just before the boundary)', () => {
    const gap = two(['N', 'AY']), legato = two(['AA']);
    expect(db(rms(gap, 0.975, 1.0), rms(legato, 0.975, 1.0))).toBeLessThanOrEqual(-6);
  });
  it('vowel-onset (melisma) notes stay legato', () => {
    const b = two(['AA']);
    expect(db(rms(b, 0.975, 1.0), rms(b, 0.5, 0.9))).toBeGreaterThan(-3);
  });
});

// Choir reference has a 4 kHz band ~12 dB stronger than four formants give: a fixed
// parallel F5 (Klatt), fitted to the reference spectrum (4 kHz at first; 3.7 kHz once F3/F4 became
// shared, choir-match-2).
describe('fifth formant', () => {
  function bandPower(b: Float32Array, lo: number, hi: number): number {
    const i0 = Math.round(0.15 * SR), n = Math.round(0.3 * SR);
    let s = 0;
    for (let f = lo; f <= hi; f += 10) {
      let re = 0, im = 0;
      for (let k = 0; k < n; k++) {
        const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * k) / (n - 1));
        const a = (2 * Math.PI * f * k) / SR;
        re += b[i0 + k] * w * Math.cos(a);
        im -= b[i0 + k] * w * Math.sin(a);
      }
      s += re * re + im * im;
    }
    return s;
  }
  for (const v of ['AA', 'IY', 'UW', 'EH']) {
    it(`${v}: 3.55-3.85 kHz is >= 10 dB above 4.35-4.65 kHz (pitches 50/57/64)`, () => {
      let peakP = 0, aboveP = 0;
      for (const pitch of [50, 57, 64]) {
        const b = renderVoice([{ pitch, start: 0, dur: 1, phonemes: [v] }], { sampleRate: SR, duration: 1.2, lofi: false, formantScale: 1 });
        peakP += bandPower(b, 3550, 3850);
        aboveP += bandPower(b, 4350, 4650);
      }
      expect(10 * Math.log10(peakP / aboveP)).toBeGreaterThanOrEqual(10);
    });
  }
});
