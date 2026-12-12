import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { gainsFor, segmentAt, loadErrorMessage, positionAt, formatTime } from '../src/player';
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

describe('loadErrorMessage / positionAt', () => {
  it('404 message', () => {
    expect(loadErrorMessage('a.mid', new Error('HTTP 404'), 404)).toBe('Could not load a.mid (HTTP 404)');
    expect(loadErrorMessage('a.mid', new Error('bad header'))).toBe('Could not load a.mid: bad header');
  });
  it('position is relative to start and clamped', () => {
    expect(positionAt(5, 2, 10)).toBe(3);
    expect(positionAt(20, 2, 10)).toBe(10);
    expect(positionAt(1, 2, 10)).toBe(0);
  });
  it('ui guards load failure and double start', () => {
    const src = readFileSync('src/ui.ts', 'utf8');
    expect(src).toContain('res.ok');
    expect(src).toContain('starting');
  });
});

describe('formatTime', () => {
  it('formats seconds as m:ss, flooring and clamping at 0', () => {
    expect(formatTime(0)).toBe('0:00');
    expect(formatTime(9.9)).toBe('0:09');
    expect(formatTime(151.2)).toBe('2:31');
    expect(formatTime(-3)).toBe('0:00');
    expect(formatTime(NaN)).toBe('0:00');
  });
});
