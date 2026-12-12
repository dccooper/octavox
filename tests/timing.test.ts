import { describe, it, expect } from 'vitest';
import { applyLeads } from '../src/timing';
import { phoneme, segmentNote } from '../src/phonemes';
import type { Note } from '../src/types';

const d = (...c: string[]) => c.reduce((a, k) => a + phoneme(k).dur, 0);
const N = (start: number, dur: number, phonemes: string[]): Note => ({ pitch: 60, start, dur, phonemes });

describe('applyLeads', () => {
  it('shifts a first note by its onset', () => {
    const [n] = applyLeads([N(1, 1, ['S', 'AY'])]);
    expect(n.start).toBeCloseTo(1 - d('S'), 9);
    expect(n.dur).toBeCloseTo(1 + d('S'), 9);
  });
  it('steals from the previous note', () => {
    const o = applyLeads([N(0.5, 0.5, ['AA']), N(1, 1, ['B', 'R', 'AY', 'T'])]);
    const on = d('B', 'R');
    expect(o[0].dur).toBeCloseTo(0.5 - on, 9);
    expect(o[1].start).toBeCloseTo(1 - on, 9);
    expect(o[1].dur).toBeCloseTo(1 + on, 9);
  });
  it('leaves vowel-first notes unchanged', () => {
    expect(applyLeads([N(0, 1, ['AA'])])).toEqual([N(0, 1, ['AA'])]);
  });
  it('test_keeps_half', () => {
    const on = d('S', 'T', 'R');
    expect(on).toBeGreaterThan(0.1);
    const o = applyLeads([N(1, 0.1, ['AA']), N(1.1, 1, ['S', 'T', 'R', 'IY', 'T'])]);
    expect(o[0].dur).toBeCloseTo(0.05, 9);
    expect(o[1].start).toBeCloseTo(1.05, 9);
    expect(o[1].start + o[1].dur).toBeCloseTo(2.1, 9);
  });
  it('test_rest_first', () => {
    const o = applyLeads([N(0, 0.5, ['AA']), N(0.8, 1, ['S', 'AY'])]);
    expect(o[0]).toEqual(N(0, 0.5, ['AA']));
    expect(o[1].start).toBeCloseTo(0.8 - d('S'), 9);
  });
  it('test_start_zero', () => {
    const [n] = applyLeads([N(0, 1, ['S', 'AY'])]);
    expect(n.start).toBe(0);
    expect(n.dur).toBe(1);
  });
  it('test_extra_fields', () => {
    const o = applyLeads([{ ...N(1, 1, ['S', 'AY']), gain: 0.7 }]);
    expect(o[0].gain).toBe(0.7);
  });
  it('test_unsorted_input', () => {
    const input = [N(2, 1, ['AA']), N(0, 1, ['AA']), N(1, 1, ['AA'])];
    const o = applyLeads(input);
    expect(o.map((n) => n.start)).toEqual([0, 1, 2]);
    expect(input[0].start).toBe(2);
  });
  it('test_vowel_on_beat', () => {
    const [n] = applyLeads([N(1, 1, ['S', 'AY'])]);
    const segs = segmentNote(n);
    const v = segs.find((s) => phoneme(s.code).vowel)!;
    expect(Math.abs(v.start - 1)).toBeLessThan(0.001);
  });
});
