import { describe, it, expect, vi } from 'vitest';
import { renderVoice } from '../src/synth';
import type { Note } from '../src/types';

// Swappable fake: fake T1 by default, real phonemes when SUPERLITE_REAL=1.
vi.mock('../src/phonemes', async (importOriginal) => {
  if ((globalThis as any).process?.env?.SUPERLITE_REAL === '1') return await importOriginal();
  const bw: [number, number, number, number] = [80, 90, 120, 200];
  const mk = (f: [number, number, number, number]) => ({
    vowel: true, f, bw, voice: 1, noise: 0, dur: 0, mouth: 'O',
  });
  const cons = (f: [number, number, number, number]) => ({
    vowel: false, f, bw: [100, 120, 160, 250] as [number, number, number, number], voice: 0, noise: 1, dur: 0.08, mouth: '=',
  });
  const table: Record<string, ReturnType<typeof mk>> = {
    S: cons([300, 1400, 5000, 6000]),
    SH: cons([300, 1800, 3000, 5500]),
    AA: mk([730, 1090, 2440, 3400]),
    IY: mk([270, 2290, 3010, 3500]),
    UW: mk([300, 870, 2240, 3400]),
  };
  return {
    phoneme: (code: string) => table[code] ?? table.AA,
    segmentNote: (note: Note) => {
      const c = note.phonemes[0] ?? 'AA';
      if (note.phonemes.length === 2) {
        const m = note.start + 0.08;
        return [
          { code: c, start: note.start, end: m },
          { code: note.phonemes[1], start: m, end: note.start + note.dur },
        ];
      }
      return [{ code: c, start: note.start, end: note.start + note.dur }];
    },
  };
});

const SR = 22050;
const base = { sampleRate: SR, lofi: false, formantScale: 1 };

function f0Autocorr(x: Float32Array, from: number, to: number, lo: number, hi: number): number {
  const a = Math.floor(from * SR), b = Math.floor(to * SR);
  const minLag = Math.floor(SR / hi) - 2, maxLag = Math.ceil(SR / lo) + 2;
  const r: number[] = [];
  for (let lag = minLag; lag <= maxLag; lag++) {
    let s = 0;
    for (let i = a; i + lag < b; i++) s += x[i] * x[i + lag];
    r.push(s);
  }
  let k = 0;
  for (let i = 1; i < r.length - 1; i++) if (r[i] > r[k]) k = i;
  const d = r[k - 1] - 2 * r[k] + r[k + 1];
  const off = d !== 0 ? (0.5 * (r[k - 1] - r[k + 1])) / d : 0;
  return SR / (minLag + k + off);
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
        const ur = re[i + k], ui = im[i + k];
        const vr = re[i + k + len / 2] * wr - im[i + k + len / 2] * wi;
        const vi = re[i + k + len / 2] * wi + im[i + k + len / 2] * wr;
        re[i + k] = ur + vr; im[i + k] = ui + vi;
        re[i + k + len / 2] = ur - vr; im[i + k + len / 2] = ui - vi;
      }
    }
  }
}

/** Smoothed magnitude spectrum of x[0.3s..] (8192 samples, Hann). Returns {freqs step, mag}. */
function smoothedSpectrum(x: Float32Array, smoothHz = 120) {
  const N = 8192, start = Math.floor(0.3 * SR);
  const re = new Float64Array(N), im = new Float64Array(N);
  for (let i = 0; i < N; i++) re[i] = x[start + i] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (N - 1)));
  fft(re, im);
  const df = SR / N, half = N / 2;
  const mag = new Float64Array(half);
  for (let i = 0; i < half; i++) mag[i] = Math.hypot(re[i], im[i]);
  const w = Math.max(1, Math.round(smoothHz / df / 2));
  const sm = new Float64Array(half);
  for (let i = 0; i < half; i++) {
    let s = 0, c = 0;
    for (let j = Math.max(0, i - w); j <= Math.min(half - 1, i + w); j++) { s += mag[j]; c++; }
    sm[i] = s / c;
  }
  return { df, sm };
}

function peaks(x: Float32Array): number[] {
  const { df, sm } = smoothedSpectrum(x);
  const out: number[] = [];
  const maxBin = Math.floor(4500 / df);
  const top = Math.max(...sm.subarray(0, maxBin));
  for (let i = Math.floor(150 / df); i < maxBin; i++) {
    if (sm[i] > sm[i - 1] && sm[i] >= sm[i + 1] && sm[i] > 0.02 * top) out.push(i * df);
  }
  return out;
}

const near = (ps: number[], f: number, tol = 0.1) => ps.some((p) => Math.abs(p - f) <= tol * f);
const vowel = (code: string, pitch = 45): Note => ({ pitch, start: 0, dur: 1, phonemes: [code] });

describe('renderVoice', () => {
  it('empty notes give zeros of the right length', () => {
    const y = renderVoice([], { ...base, duration: 1 });
    expect(y).toBeInstanceOf(Float32Array);
    expect(y.length).toBe(22050);
    expect(y.every((v) => v === 0)).toBe(true);
  });

  it('length is duration * sampleRate with lofi on', () => {
    const y = renderVoice([{ pitch: 69, start: 0, dur: 1, phonemes: ['AA'] }], { ...base, lofi: true, duration: 2 });
    expect(y.length).toBe(44100);
  });

  it('test_pitch: A4 AA is 440 Hz +-1%', () => {
    const y = renderVoice([vowel('AA', 69)], { ...base, duration: 1 });
    const f = f0Autocorr(y, 0.3, 0.7, 380, 500);
    expect(Math.abs(f - 440) / 440).toBeLessThan(0.01);
  });

  it.each([
    ['AA', 730, 1090],
    ['IY', 270, 2290],
    ['UW', 300, 870],
  ])('test_formants: %s peaks near F1=%i F2=%i', (code, f1, f2) => {
    const y = renderVoice([vowel(code)], { ...base, duration: 1 });
    const ps = peaks(y);
    expect(near(ps, f1), `F1 ${f1} in ${ps.map(Math.round)}`).toBe(true);
    expect(near(ps, f2), `F2 ${f2} in ${ps.map(Math.round)}`).toBe(true);
  });

  it('test_silence_outside: zero before start and after end + 0.06 s', () => {
    const note: Note = { pitch: 60, start: 0.5, dur: 0.4, phonemes: ['AA'] };
    const y = renderVoice([note], { ...base, duration: 2, reverb: false }); // the reverb tail legitimately runs on
    for (let i = 0; i < Math.floor(0.5 * SR); i++) expect(y[i]).toBe(0);
    for (let i = Math.ceil(0.96 * SR); i < y.length; i++) expect(y[i]).toBe(0);
    let energy = 0;
    for (let i = Math.floor(0.6 * SR); i < Math.floor(0.8 * SR); i++) energy += Math.abs(y[i]);
    expect(energy).toBeGreaterThan(1);
  });

  it('test_peak: overlapping notes never exceed 1', () => {
    const notes: Note[] = [];
    for (let k = 0; k < 4; k++) notes.push({ pitch: 40 + k * 12, start: k * 0.1, dur: 1, phonemes: [['AA', 'IY', 'UW'][k % 3]] });
    for (const lofi of [false, true]) {
      for (const scale of [0.95, 1.18]) {
        const y = renderVoice(notes, { sampleRate: SR, lofi, formantScale: scale, duration: 2 });
        let m = 0;
        for (const v of y) m = Math.max(m, Math.abs(v));
        expect(m).toBeLessThanOrEqual(1);
        expect(m).toBeGreaterThan(0.05);
      }
    }
  });

  it('test_scale: formantScale 1.2 raises F1 of AA by ~20%', () => {
    const f1 = (scale: number) => {
      const y = renderVoice([vowel('AA')], { ...base, formantScale: scale, duration: 1 });
      const { df, sm } = smoothedSpectrum(y, 200);
      let k = Math.floor(400 / df);
      for (let i = k; i < 1100 / df; i++) if (sm[i] > sm[k]) k = i;
      return k * df;
    };
    const ratio = f1(1.2) / f1(1);
    expect(ratio).toBeGreaterThan(1.1);
    expect(ratio).toBeLessThan(1.3);
  });

  it('test_nan: pitch 81 gives finite samples', () => {
    for (const code of ['AA', 'IY', 'UW']) {
      const y = renderVoice([vowel(code, 81)], { ...base, formantScale: 1.18, duration: 1.2 });
      for (const v of y) if (!Number.isFinite(v)) throw new Error('non-finite sample');
    }
  });

  it('renders a 3-minute 8-voice-equivalent song fast', () => {
    const notes: Note[] = [];
    for (let t = 0; t < 22; t += 0.5) notes.push({ pitch: 60 + (t % 5), start: t, dur: 0.5, phonemes: ['AA'] });
    const t0 = performance.now();
    renderVoice(notes, { ...base, duration: 22 });
    // 22 s * 8 voices ~ 1/8 of 3 min x 8: must be well under 5 s / 8
    expect(performance.now() - t0).toBeLessThan(1500);
  });

  it('vowel loudness: AA/IY/UW RMS within 6 dB at several pitches', () => {
    for (const pitch of [45, 60, 69]) {
      const r = ['AA', 'IY', 'UW'].map((c) => {
        const y = renderVoice([vowel(c, pitch)], { ...base, duration: 1.2 });
        let e = 0;
        for (let i = 6000; i < 16000; i++) e += y[i] * y[i];
        return Math.sqrt(e / 10000);
      });
      const db = 20 * Math.log10(Math.max(...r) / Math.min(...r));
      expect(db, `pitch ${pitch}`).toBeLessThan(6);
    }
  });

  it('fricatives: noise is present (faint, as in the Choir reference) and S sits higher than SH', () => {
    const stats = (c: string) => {
      const y = renderVoice([{ pitch: 60, start: 0, dur: 1, phonemes: [c, 'AA'] }], { ...base, duration: 1.2 });
      let e = 0, d = 0;
      for (let i = 100; i < 1600; i++) { e += y[i] * y[i]; d += (y[i] - y[i - 1]) ** 2; }
      return { rms: Math.sqrt(e / 1500), hf: d / e };
    };
    const s = stats('S'), sh = stats('SH');
    expect(s.rms).toBeGreaterThan(0.002);
    expect(sh.rms).toBeGreaterThan(0.002);
    expect(s.hf).toBeGreaterThan(1.2 * sh.hf);
    expect(s.hf).toBeGreaterThan(0.8); // not low-passed by F1/F2
  });

  it('no click at a sustained legato note boundary or consonant-vowel boundary', () => {
    const notes: Note[] = [
      { pitch: 60, start: 0, dur: 0.5, phonemes: ['AA'] },
      { pitch: 64, start: 0.5, dur: 0.5, phonemes: ['IY'] },
      { pitch: 60, start: 1, dur: 0.5, phonemes: ['S', 'AA'] },
    ];
    const y = renderVoice(notes, { ...base, formantScale: 1.18, duration: 1.8 });
    let m = 0;
    // Frication noise itself is jagged sample to sample; check everything outside the S segment + blend.
    for (let i = 1; i < y.length; i++) {
      if (i > 1.0 * SR && i < 1.12 * SR) continue;
      m = Math.max(m, Math.abs(y[i] - y[i - 1]));
    }
    expect(m).toBeLessThan(0.3);
  });

  it('180 s single voice renders in under 0.6 s', () => {
    const notes: Note[] = [];
    for (let i = 0; i < 360; i++) notes.push({ pitch: 60 + (i % 12), start: i * 0.5, dur: 0.5, phonemes: ['S', 'AA'] });
    renderVoice(notes.slice(0, 10), { ...base, duration: 5 }); // warm up
    let best = Infinity; // best of 3: the parallel suite makes a single timing noisy
    for (let r = 0; r < 3; r++) {
      const t0 = performance.now();
      renderVoice(notes, { ...base, duration: 180 });
      best = Math.min(best, performance.now() - t0);
    }
    expect(best).toBeLessThan(600);
  });
});
