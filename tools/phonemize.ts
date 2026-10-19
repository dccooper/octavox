// Offline lyrics tool: attaches espeak-ng phonemes to MIDI notes.
// Usage: npx tsx tools/phonemize.ts IN.mid LYRICS.txt --lang LANG > OUT.mid
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { parseMidi, writeMidi } from '../src/midi';
import type { Note, Song } from '../src/types';

const VOWELS = new Set(['AA', 'AE', 'AH', 'AO', 'AW', 'AY', 'EH', 'ER', 'EY', 'IH', 'IY', 'OW', 'OY', 'UH', 'UW', 'UE', 'OE']);

// Multi-character sequences first (longest match), then single symbols.
const IPA: Record<string, string[]> = {
  'tʃ': ['CH'], 'dʒ': ['JH'], 'ts': ['T', 'S'], 'pf': ['P', 'F'],
  'aɪ': ['AY'], 'aʊ': ['AW'], 'ɔɪ': ['OY'], 'ɔø': ['OY'], 'eɪ': ['EY'], 'oʊ': ['OW'], 'əʊ': ['OW'],
  a: ['AA'], ɑ: ['AA'], ɒ: ['AO'], ɐ: ['AH'], ʌ: ['AH'], ə: ['AH'], ɘ: ['AH'], ɜ: ['ER'], ɚ: ['ER'], ɝ: ['ER'],
  æ: ['AE'], ɛ: ['EH'], e: ['EY'], ɪ: ['IH'], i: ['IY'], ɔ: ['AO'], o: ['OW'], ʊ: ['UH'], u: ['UW'],
  y: ['UE'], ʏ: ['UE'], ʉ: ['UE'], ø: ['OE'], œ: ['OE'], ɵ: ['OE'],
  p: ['P'], b: ['B'], t: ['T'], d: ['D'], k: ['K'], g: ['G'], ɡ: ['G'],
  f: ['F'], v: ['V'], s: ['S'], z: ['Z'], ʃ: ['SH'], ʒ: ['ZH'], θ: ['TH'], ð: ['DH'], h: ['HH'],
  ɕ: ['SH'], ɧ: ['SH'], ç: ['HH'], x: ['HH'],
  m: ['M'], n: ['N'], ŋ: ['NG'], l: ['L'], ɫ: ['L'],
  r: ['R'], ɾ: ['R'], ɹ: ['R'], ʁ: ['R'], ʀ: ['R'], j: ['Y'], w: ['W'],
};
const SKIP = new Set(['ˈ', 'ˌ', 'ː', 'ˑ', '͡', '͜', '.', ' ', '-', '_', '‿', '|', '\n', '\r', 'ʔ', '?', 'ʰ']);
const MAXLEN = Math.max(...Object.keys(IPA).map((k) => k.length));

export function ipaToCodes(ipa: string): string[] {
  const s = ipa.normalize('NFC').replace(/[̀-ͯ]/g, '');
  const out: string[] = [];
  for (let i = 0; i < s.length;) {
    if (SKIP.has(s[i])) { i++; continue; }
    let hit = false;
    for (let len = MAXLEN; len >= 1; len--) {
      const m = IPA[s.slice(i, i + len)];
      if (m && s.slice(i, i + len).length === len) { out.push(...m); i += len; hit = true; break; }
    }
    if (!hit) {
      const ch = String.fromCodePoint(s.codePointAt(i)!);
      process.stderr.write(`phonemize: skipping unknown IPA symbol '${ch}'\n`);
      i += ch.length;
    }
  }
  return out;
}

export function splitSyllables(phonemes: string[], count: number): string[][] {
  const nuclei: number[] = [];
  phonemes.forEach((p, i) => { if (VOWELS.has(p)) nuclei.push(i); });
  const n = Math.min(count, nuclei.length);
  const out: string[][] = [];
  if (n === 0) {
    out.push([...phonemes]);
  } else {
    let from = 0;
    for (let k = 0; k < n - 1; k++) {
      const between = nuclei[k + 1] - nuclei[k] - 1;
      const cut = between === 0 ? nuclei[k] + 1 : between === 1 ? nuclei[k] + 1 : nuclei[k] + 2;
      out.push(phonemes.slice(from, cut));
      from = cut;
    }
    out.push(phonemes.slice(from));
  }
  const last = nuclei.length ? phonemes[nuclei[nuclei.length - 1]] : 'AA';
  while (out.length < count) out.push([last]);
  return out;
}

export function espeakIpa(word: string, lang: string, bin = 'espeak-ng'): string {
  const r = spawnSync(bin, ['-q', '--ipa', '-v', lang, '--', word.normalize('NFC')], { encoding: 'utf8' });
  if (r.error) {
    if ((r.error as NodeJS.ErrnoException).code === 'ENOENT') throw new Error('espeak-ng not found: install espeak-ng and put it on PATH');
    throw r.error;
  }
  if (r.status !== 0) throw new Error(`espeak-ng failed for '${word}': ${r.stderr}`);
  return r.stdout;
}

export function phonemizeWord(word: string, lang: string): string[] {
  return ipaToCodes(espeakIpa(word, lang));
}

const PARTS = 'SATB';

export function applyLyrics(song: Song, lyricsText: string, phonemizeWordFn: (w: string) => string[]): Song {
  const out: Song = {
    duration: song.duration,
    tracks: song.tracks.map((t) => ({ name: t.name, notes: t.notes.map((n) => ({ ...n, phonemes: [...n.phonemes] })) })),
  };
  const given = new Set<number>();
  lyricsText.replace(/^\uFEFF/, '').normalize('NFC').split(/\r?\n/).forEach((raw, ln) => {
    const line = raw.trim();
    if (!line || line.startsWith('#')) return;
    const m = /^([SATBsatb])\s*:\s*(.*)$/.exec(line);
    if (!m) throw new Error(`lyrics line ${ln + 1}: expected 'S|A|T|B: words'`);
    const ti = PARTS.indexOf(m[1].toUpperCase());
    const track = out.tracks[ti];
    given.add(ti);
    if (!track) throw new Error(`lyrics line ${ln + 1}: song has no track for part ${m[1].toUpperCase()}`);
    const sorted = [...track.notes].sort((a, b) => a.start - b.start || b.pitch - a.pitch);
    // Notes sharing a start time (chord within one part) form one slot and share a syllable.
    const slots: (typeof sorted)[] = [];
    for (const n of sorted) {
      const last = slots[slots.length - 1];
      if (last && last[0].start === n.start) last.push(n); else slots.push([n]);
    }
    const notes = slots;
    const sylls: string[][] = [];
    for (const tok of m[2].split(/\s+/).filter(Boolean)) {
      if (tok === '_') {
        const prev = sylls[sylls.length - 1];
        const v = prev && [...prev].reverse().find((p) => VOWELS.has(p));
        sylls.push([v ?? 'AA']);
        continue;
      }
      // '_' between hyphens (Si-_-lent) holds the previous syllable's vowel inside the word
      const raw = tok.replace(/[\u2018\u2019\u02BC]/g, "'").split('-').map((p) => (p === '_' ? p : p.replace(/[^\p{L}\p{N}']/gu, ''))).filter(Boolean);
      const parts = raw.filter((p) => p !== '_');
      if (!parts.length) continue;
      const split = splitSyllables(phonemizeWordFn(parts.join('')), parts.length);
      for (const p of raw) {
        if (p !== '_') { sylls.push(split.shift()!); continue; }
        const v = [...(sylls[sylls.length - 1] ?? [])].reverse().find((x) => VOWELS.has(x));
        sylls.push([v ?? 'AA']);
      }
    }
    if (sylls.length > notes.length) {
      process.stderr.write(`phonemize: part ${m[1].toUpperCase()} has ${sylls.length} syllables but ${notes.length} notes; extra dropped\n`);
    } else if (sylls.length < notes.length) {
      process.stderr.write(`phonemize: part ${m[1].toUpperCase()} has ${sylls.length} syllables but ${notes.length} notes; last notes unsung\n`);
    }
    sylls.slice(0, notes.length).forEach((s, i) => { for (const n of notes[i]) n.phonemes = [...s]; });
  });
  if (given.has(0)) out.tracks.forEach((t, i) => { if (i > 0 && !given.has(i)) followSoprano(out.tracks[0].notes, t.notes); });
  return out;
}

/**
 * Parts without a lyrics line sing the syllable of the soprano note sounding at each note start
 * (the last soprano note started, inside a soprano rest). A second note within the same soprano
 * note continues the previous vowel. ponytail: homophonic songs only; imitative parts get wrong words.
 */
function followSoprano(sop: Note[], notes: Note[]): void {
  const s = [...sop].sort((a, b) => a.start - b.start);
  let prevIdx = -1;
  let prev: string[] = [];
  for (const n of [...notes].sort((a, b) => a.start - b.start)) {
    let idx = -1;
    for (let k = 0; k < s.length && s[k].start <= n.start + 1e-6; k++) idx = k;
    if (idx < 0) idx = 0;
    if (idx === prevIdx) {
      const v = [...prev].reverse().find((p) => VOWELS.has(p));
      n.phonemes = [v ?? 'AA'];
    } else n.phonemes = [...(s[idx]?.phonemes ?? [])];
    prevIdx = idx;
    prev = n.phonemes;
  }
}

function main(): void {
  const args = process.argv.slice(2);
  let lang = 'en';
  const pos: string[] = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--lang') lang = args[++i];
    else pos.push(args[i]);
  }
  if (pos.length !== 2 || !lang) {
    process.stderr.write('usage: phonemize.ts IN.mid LYRICS.txt --lang LANG > OUT.mid\n');
    process.exit(2);
  }
  try {
    const song = parseMidi(new Uint8Array(readFileSync(pos[0])));
    const res = applyLyrics(song, readFileSync(pos[1], 'utf8'), (w) => phonemizeWord(w, lang));
    process.stdout.write(Buffer.from(writeMidi(res)));
  } catch (e) {
    process.stderr.write(`phonemize: ${(e as Error).message}\n`);
    process.exit(1);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
