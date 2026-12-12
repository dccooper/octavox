import type { Note } from './types';
import { phoneme } from './phonemes';

const MAX_STEAL = 0.5; // share of the previous note's input duration an onset may borrow

// Consonant time before the first vowel (a note with no vowel gets an AA appended by segmentNote).
function onsetLength(n: Note): number {
  let t = 0;
  for (const k of n.phonemes) {
    const p = phoneme(k);
    if (p.vowel) break;
    t += p.dur;
  }
  return t;
}

// Moves onset consonants before the beat so the vowel lands on it: start -= lead, dur += lead,
// and the previous note gives up whatever the gap since its end does not cover.
export function applyLeads<T extends Note>(notes: T[]): T[] {
  const src = [...notes].sort((a, b) => a.start - b.start);
  const out = src.map((n) => ({ ...n }));
  for (let i = 0; i < src.length; i++) {
    const onset = onsetLength(src[i]);
    if (onset <= 0) continue;
    const prev = i > 0 ? src[i - 1] : null;
    const gap = prev ? Math.max(0, src[i].start - (prev.start + prev.dur)) : src[i].start;
    const room = gap + (prev ? MAX_STEAL * prev.dur : 0);
    const lead = Math.max(0, Math.min(onset, room));
    if (lead <= 0) continue;
    out[i].start = src[i].start - lead;
    out[i].dur = src[i].dur + lead;
    if (prev) out[i - 1].dur -= Math.max(0, lead - gap);
  }
  return out;
}
