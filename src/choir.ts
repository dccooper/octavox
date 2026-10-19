import type { Doll, Note, Song } from './types';

type Part = Doll['part'];

const d = (name: string, voice: string, low: number, high: number, part: Part, formantScale: number): Doll => ({
  name, voice, low, high, part, formantScale,
});

// formantScale is 1 for every doll: the Choir reference fits best with one vocal tract
// shared by all voices (they differ by pitch only).
export const DOLLS: Doll[] = [
  d('Boulder', 'bass', 40, 60, 'B', 1),
  d('Fennimore', 'baritone', 43, 63, 'B', 1),
  d('Quill', 'tenor', 47, 67, 'T', 1),
  d('Marguerite', 'contralto', 52, 72, 'T', 1),
  d('Juniper', 'alto', 54, 74, 'A', 1),
  d('Wren', 'mezzo-soprano', 57, 77, 'A', 1),
  d('Clementine', 'mezzo-soprano', 59, 79, 'S', 1),
  d('Tinsel', 'soprano', 61, 81, 'S', 1),
];

/** Shift by octaves until pitch lies in [low, high]. */
export function foldIntoRange(pitch: number, low: number, high: number): number {
  let p = pitch;
  while (p < low) p += 12;
  while (p > high) p -= 12;
  return p;
}

const ORDER: Part[] = ['S', 'A', 'T', 'B'];
const WORDS: [string[], Part][] = [
  [['soprano', 'sopran', 'soprani', 'discant', 'descant'], 'S'],
  [['alto', 'alt', 'altus', 'contralto'], 'A'],
  [['tenor', 'tenore', 'tenori'], 'T'],
  [['bass', 'basso', 'bassus', 'bas', 'baß', 'bassi'], 'B'],
];

/** Match English/German/abbreviated voice names ('Soprano 1', 'Sopran', 'Alt', 'S.', 'Ten.'). */
function partOfName(name: string): Part | null {
  const words = name.toLowerCase().match(/[a-zäöüß]+/g) ?? [];
  // whole name is a single abbreviation or voice word: any prefix of a voice word (>= 1 letter)
  if (words.length === 1) {
    const w = words[0];
    for (const [kw, p] of WORDS) if (kw.some((k) => k.startsWith(w) && (w.length > 1 || k === kw[0]))) return p;
  }
  for (const w of words) for (const [kw, p] of WORDS) if (kw.includes(w) || (w.length > 4 && kw.some((k) => k.length > 4 && w.startsWith(k)))) return p;
  return null;
}

export function allocate(song: Song): Record<string, Note[]> {
  const byPart: Partial<Record<Part, Note[]>> = {};
  const named = song.tracks.map((t) => partOfName(t.name));
  if (named.some((p) => p !== null)) {
    song.tracks.forEach((t, i) => {
      const p = named[i];
      if (p && !byPart[p] && t.notes.length > 0) byPart[p] = t.notes;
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
