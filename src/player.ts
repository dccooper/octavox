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

/** Human-readable load failure message (no stack, no HTML). */
export function loadErrorMessage(file: string, err: unknown, httpStatus?: number): string {
  if (httpStatus !== undefined && httpStatus !== 200) return `Could not load ${file} (HTTP ${httpStatus})`;
  const why = err instanceof Error ? err.message : String(err);
  return `Could not load ${file}: ${why}`;
}

/** Playback position in song seconds, clamped to [0, duration]. */
export function positionAt(now: number, startTime: number, duration: number): number {
  return Math.max(0, Math.min(duration, now - startTime));
}

/** Master gain before the destination: measured, 1/√8 keeps the 8-voice sum under 1.0 for all 44 songs (worst 0.76). */
export const MASTER_GAIN = 1 / Math.sqrt(8);

/** Seconds as m:ss for the transport readout. */
export function formatTime(sec: number): string {
  const s = Number.isFinite(sec) && sec > 0 ? Math.floor(sec) : 0;
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
