import type { Segment } from './types';

/** Gain per doll: solo wins over mute. */
export function gainsFor(names: string[], muted: Set<string>, solo: string | null): number[] {
  return names.map((n) => (solo !== null ? (n === solo ? 1 : 0) : muted.has(n) ? 0 : 1));
}

/** Half-open [start, end) lookup. */
export function segmentAt(segs: Segment[], t: number): Segment | null {
  for (const s of segs) if (t >= s.start && t < s.end) return s;
  return null;
}
