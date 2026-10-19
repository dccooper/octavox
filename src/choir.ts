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

/** 0 for "Soprano 1" / "S1" / "Sopran I", 1 for "... 2" / "II", null when undivided. */
function divisionOf(name: string): 0 | 1 | null {
  const m = name.toLowerCase().match(/(?:(\d)|\b(ii?))\W*$/);
  if (!m) return null;
  const d = m[1] ? Number(m[1]) - 1 : m[2].length - 1;
  return d === 0 || d === 1 ? d : null;
}

const fold = (ns: Note[], doll: Doll): Note[] =>
  ns.map((n) => ({ ...n, pitch: foldIntoRange(n.pitch, doll.low, doll.high), phonemes: [...n.phonemes] }));

/**
 * Second voice for a single-line section: per note, a chord tone (pitch class sounding in any
 * part at the note's start) 3-9 semitones away from the line in `dir`, other than the line's
 * pitch class, nearest the previous harmony note. Falls back to doubling the line.
 * ponytail: no voice-leading rules (parallels, crossing); add if it sounds wrong.
 */
function harmonize(line: Note[], doll: Doll, dir: 1 | -1, all: Note[]): Note[] {
  let prev: number | null = null;
  return line.map((n) => {
    const t = n.start + 1e-3;
    const pcs = new Set(all.filter((o) => o.start <= t && t < o.start + o.dur).map((o) => o.pitch % 12));
    pcs.delete(n.pitch % 12);
    const cands: number[] = [];
    for (let g = 3; g <= 9; g++) {
      const h = n.pitch + dir * g;
      if (pcs.has(((h % 12) + 12) % 12) && h >= doll.low && h <= doll.high) cands.push(h);
    }
    // first note: closest to the line (highest below / lowest above); then nearest the previous note
    const p = prev;
    const pick = cands.length === 0 ? foldIntoRange(n.pitch, doll.low, doll.high)
      : p === null ? cands[0] : cands.reduce((a, b) => (Math.abs(b - p) < Math.abs(a - p) ? b : a));
    if (cands.length) prev = pick;
    return { ...n, pitch: pick, phonemes: [...n.phonemes] };
  });
}

export function allocate(song: Song): Record<string, Note[]> {
  // byPart[p][d]: division d's notes (index 0 also holds an undivided line)
  const byPart: Partial<Record<Part, (Note[] | undefined)[]>> = {};
  const named = song.tracks.map((t) => partOfName(t.name));
  if (named.some((p) => p !== null)) {
    song.tracks.forEach((t, i) => {
      const p = named[i];
      if (!p || t.notes.length === 0) return;
      const slots = (byPart[p] ??= []);
      const d = divisionOf(t.name) ?? 0;
      if (!slots[d]) slots[d] = t.notes;
    });
  } else {
    song.tracks.filter((t) => t.notes.length > 0).slice(0, 4).forEach((t, i) => {
      byPart[ORDER[i]] = [t.notes];
    });
  }
  const out: Record<string, Note[]> = {};
  for (const part of ORDER) {
    const [upper, lower] = DOLLS.filter((d) => d.part === part).sort((a, b) => b.high - a.high);
    const [one, two] = byPart[part] ?? [];
    const lineDoll = part === 'B' ? lower : upper; // the bass line stays at the bottom
    const harmDoll = part === 'B' ? upper : lower;
    if (one && two) {
      out[upper.name] = fold(one, upper);
      out[lower.name] = fold(two, lower);
    } else if (one || two) {
      const line = fold((one ?? two)!, lineDoll);
      const all = Object.values(byPart).flatMap((sl) => sl!.flatMap((x) => x ?? []));
      out[lineDoll.name] = line;
      out[harmDoll.name] = harmonize(line, harmDoll, part === 'B' ? 1 : -1, all);
    } else {
      out[upper.name] = [];
      out[lower.name] = [];
    }
  }
  return out;
}
