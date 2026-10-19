import type { Doll, Note, Song } from './types';

type Part = Doll['part'];

const d = (name: string, voice: string, low: number, high: number, part: Part, formantScale: number): Doll => ({
  name, voice, low, high, part, formantScale,
});

export const DOLLS: Doll[] = [
  d('Boulder', 'bass', 40, 60, 'B', 0.95),
  d('Fennimore', 'baritone', 43, 63, 'B', 0.98),
  d('Quill', 'tenor', 47, 67, 'T', 1.0),
  d('Marguerite', 'contralto', 52, 72, 'T', 1.08),
  d('Juniper', 'alto', 54, 74, 'A', 1.1),
  d('Wren', 'mezzo-soprano', 57, 77, 'A', 1.14),
  d('Clementine', 'mezzo-soprano', 59, 79, 'S', 1.15),
  d('Tinsel', 'soprano', 61, 81, 'S', 1.18),
];

/** Shift by octaves until pitch lies in [low, high]. */
export function foldIntoRange(pitch: number, low: number, high: number): number {
  let p = pitch;
  while (p < low) p += 12;
  while (p > high) p -= 12;
  return p;
}

const ORDER: Part[] = ['S', 'A', 'T', 'B'];
const WORDS: [string, Part][] = [['soprano', 'S'], ['alto', 'A'], ['tenor', 'T'], ['bass', 'B']];

function partOfName(name: string): Part | null {
  const n = name.trim().toLowerCase();
  for (const [w, p] of WORDS) if (n.includes(w) || n === p.toLowerCase()) return p;
  return null;
}

export function allocate(song: Song): Record<string, Note[]> {
  const byPart: Partial<Record<Part, Note[]>> = {};
  const named = song.tracks.map((t) => partOfName(t.name));
  if (named.some((p) => p !== null)) {
    song.tracks.forEach((t, i) => {
      const p = named[i];
      if (p && !byPart[p]) byPart[p] = t.notes;
    });
  } else {
    song.tracks.filter((t) => t.notes.length > 0).slice(0, 4).forEach((t, i) => {
      byPart[ORDER[i]] = t.notes;
    });
  }
  const out: Record<string, Note[]> = {};
  for (const doll of DOLLS) {
    out[doll.name] = (byPart[doll.part] ?? []).map((n) => ({
      ...n,
      pitch: foldIntoRange(n.pitch, doll.low, doll.high),
      phonemes: [...n.phonemes],
    }));
  }
  return out;
}
