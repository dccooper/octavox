import { describe, it, expect } from 'vitest';
// @ts-ignore node types not installed (no extra deps allowed)
import { readFileSync } from 'node:fs';
import { gainsFor, segmentAt } from '../src/player';
import type { Segment } from '../src/types';

describe('gainsFor', () => {
  it('mute', () => {
    expect(gainsFor(['A', 'B', 'C'], new Set(['B']), null)).toEqual([1, 0, 1]);
  });
  it('solo', () => {
    expect(gainsFor(['A', 'B', 'C'], new Set(), 'C')).toEqual([0, 0, 1]);
  });
  it('test_solo_overrides_mute', () => {
    expect(gainsFor(['A', 'B', 'C'], new Set(['C', 'A']), 'C')).toEqual([0, 0, 1]);
  });
});

describe('segmentAt', () => {
  const segs: Segment[] = [
    { code: 'S', start: 1, end: 1.08 },
    { code: 'AY', start: 1.08, end: 2 },
  ];
  it('inside', () => {
    expect(segmentAt(segs, 1.05)).toBe(segs[0]);
  });
  it('test_segment_boundary', () => {
    expect(segmentAt(segs, 1.08)).toBe(segs[1]);
    expect(segmentAt(segs, 1)).toBe(segs[0]);
    expect(segmentAt(segs, 2)).toBeNull();
    expect(segmentAt(segs, 0.5)).toBeNull();
    expect(segmentAt([], 1)).toBeNull();
  });
});

describe('test_xss', () => {
  it('no innerHTML', () => {
    for (const f of ['src/ui.ts', 'src/main.ts']) {
      expect(readFileSync(f, 'utf8')).not.toContain('innerHTML');
    }
  });
});
