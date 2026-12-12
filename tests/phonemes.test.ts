import { describe, it, expect } from 'vitest';
import { PHONEMES, phoneme, segmentNote, mouthFor, VOWEL_F3, VOWEL_F4 } from '../src/phonemes';

const VOWELS = 'AA AE AH AO AW AY EH ER EY IH IY OW OY UH UW UE OE'.split(' ');
const CONS = 'B CH D DH F G HH JH K L M N NG P R S SH T TH V W Y Z ZH'.split(' ');

const MS: Record<string, number> = { S: 84, Z: 60, SH: 84, ZH: 56, F: 80, V: 48, TH: 72, DH: 40, HH: 64, CH: 100, JH: 80, P: 68, B: 68, T: 60, D: 60, K: 64, G: 64, M: 56, N: 48, NG: 76, L: 64, R: 64, W: 64, Y: 64 };

describe('phonemes', () => {
  it('test_durations_table', () => {
    expect(Object.keys(MS)).toHaveLength(24);
    for (const [c, ms] of Object.entries(MS)) expect(PHONEMES[c].dur).toBeCloseTo(ms / 1000, 6);
  });
  it('test_vowels_dur_zero', () => {
    for (const v of VOWELS) expect(PHONEMES[v].dur).toBe(0);
  });
  it('test_all_codes', () => {
    for (const c of [...VOWELS, ...CONS]) {
      const p = PHONEMES[c];
      expect(p, c).toBeDefined();
      expect(p.vowel).toBe(VOWELS.includes(c));
      for (let i = 1; i < 4; i++) expect(p.f[i]).toBeGreaterThan(p.f[i - 1]);
      p.bw.forEach((b) => expect(b).toBeGreaterThan(0));
    }
  });
  it('test_vowel_formants', () => {
    expect(phoneme('AA').f.slice(0, 2)).toEqual([730, 1090]);
    expect(phoneme('IY').f.slice(0, 2)).toEqual([270, 2290]);
    expect(phoneme('UW').f.slice(0, 2)).toEqual([300, 870]);
  });
  it('test_mouths', () => {
    for (const c of ['AA', 'AE', 'AH', 'AO', 'AW', 'AY']) expect(mouthFor(c)).toBe('O');
    for (const c of ['UW', 'UH', 'OW', 'OY', 'UE', 'OE']) expect(mouthFor(c)).toBe('o');
    for (const c of ['IY', 'IH', 'EH', 'EY', 'ER']) expect(mouthFor(c)).toBe('-');
    for (const c of CONS) expect(mouthFor(c)).toBe('=');
    expect(mouthFor(null)).toBe('.');
  });
  it('e.g. phoneme', () => {
    expect(phoneme('AA')).toEqual({ vowel: true, f: [730, 1090, VOWEL_F3, VOWEL_F4], bw: [80, 90, 120, 350], voice: 1, noise: 0, dur: 0, mouth: 'O' });
    expect(phoneme('QQ')).toEqual(phoneme('AA'));
  });
  it('durations and noise', () => {
    expect(PHONEMES.M.dur).toBeCloseTo(0.056, 6);
    expect(PHONEMES.S.noise).toBe(1);
    expect(PHONEMES.S.voice).toBe(0);
    expect(PHONEMES.Z.voice).toBe(0.5);
  });
  it('e.g. segmentNote', () => {
    const s = segmentNote({ pitch: 60, start: 1, dur: 1, phonemes: ['S', 'AY'] });
    expect(s).toHaveLength(2);
    expect(s[0].code).toBe('S');
    expect(s[0].start).toBe(1);
    expect(s[0].end).toBeCloseTo(1.08);
    expect(s[1].start).toBeCloseTo(1.08);
    expect(s[1].end).toBe(2);
    expect(segmentNote({ pitch: 60, start: 0, dur: 0.5, phonemes: [] })).toEqual([{ code: 'AA', start: 0, end: 0.5 }]);
  });
  it('test_tiny_note_scaling', () => {
    const n = { pitch: 60, start: 0, dur: 0.1, phonemes: ['S', 'T', 'R', 'IY', 'NG', 'K', 'S'] };
    const s = segmentNote(n);
    const iy = s.find((x) => x.code === 'IY')!;
    expect(iy.end - iy.start).toBeGreaterThan(0);
    const i = s.indexOf(iy);
    const lead = s.slice(0, i).reduce((a, x) => a + x.end - x.start, 0);
    const trail = s.slice(i + 1).reduce((a, x) => a + x.end - x.start, 0);
    expect(lead).toBeLessThanOrEqual(0.05 + 1e-9);
    expect(trail).toBeLessThanOrEqual(0.05 + 1e-9);
    expect(s[0].start).toBe(0);
    expect(s[s.length - 1].end).toBeCloseTo(0.1);
    for (let k = 1; k < s.length; k++) expect(s[k].start).toBeCloseTo(s[k - 1].end);
  });
  it('test_no_vowel', () => {
    const s = segmentNote({ pitch: 60, start: 0, dur: 1, phonemes: ['S', 'T'] });
    expect(s.map((x) => x.code)).toEqual(['S', 'T', 'AA']);
    expect(s[0].end).toBeCloseTo(0.084);
    expect(s[1].end).toBeCloseTo(0.144);
    expect(s[2].start).toBeCloseTo(0.144);
    expect(s[2].end).toBe(1);
  });
  it('inner consonants and trailing', () => {
    const s = segmentNote({ pitch: 60, start: 0, dur: 1, phonemes: ['AA', 'N', 'IY', 'T'] });
    expect(s.map((x) => x.code)).toEqual(['AA', 'N', 'IY', 'T']);
    expect(s[1].end - s[1].start).toBeCloseTo(0.048);
    expect(s[0].end - s[0].start).toBeCloseTo((1 - 0.108) / 2);
    expect(s[3].end).toBe(1);
    expect(s[3].end - s[3].start).toBeCloseTo(0.06);
  });
  it('mouthFor unknown code', () => {
    expect(mouthFor('QQ')).toBe('O');
  });
});
