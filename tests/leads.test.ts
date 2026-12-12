import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { renderVoice } from '../src/synth';
import { leadSegments } from '../src/ui';
import { applyLeads } from '../src/timing';
import { segmentNote } from '../src/phonemes';
import type { Note } from '../src/types';

const SR = 22050;
const rms = (b: Float32Array, a: number, z: number) => {
  let s = 0;
  const i0 = Math.round(a * SR), i1 = Math.round(z * SR);
  for (let i = i0; i < i1; i++) s += b[i] ** 2;
  return Math.sqrt(s / (i1 - i0));
};

describe('leads wired into synth and UI', () => {
  it('test_onset_before_beat', () => {
    const b = renderVoice([{ pitch: 60, start: 1, dur: 1, phonemes: ['S', 'AY'] }], { sampleRate: SR, duration: 3, lofi: false, reverb: false, formantScale: 1 });
    expect(rms(b, 0.93, 0.99)).toBeGreaterThan(1e-4);
  });
  it('test_no_artic', () => {
    const src = readFileSync('src/synth.ts', 'utf8');
    expect(src).not.toMatch(/ARTIC|articulate/);
  });
  it('test_ui_same_timing', () => {
    const notes: Note[] = [
      { pitch: 60, start: 0, dur: 0.5, phonemes: ['S', 'AY'] },
      { pitch: 62, start: 0.5, dur: 0.5, phonemes: ['T', 'AA'] },
      { pitch: 64, start: 1.2, dur: 1, phonemes: ['AA'] },
    ];
    expect(leadSegments(notes)).toEqual(applyLeads(notes).flatMap(segmentNote));
  });
  it('first note with an onset at t=0 is finite and not negative', () => {
    const notes: Note[] = [{ pitch: 60, start: 0, dur: 1, phonemes: ['S', 'AY'] }];
    const b = renderVoice(notes, { sampleRate: SR, duration: 2, lofi: false, formantScale: 1 });
    expect(b.every(Number.isFinite)).toBe(true);
    expect(leadSegments(notes).every((s) => s.start >= 0)).toBe(true);
  });
});
