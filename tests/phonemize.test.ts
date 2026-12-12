import { describe, it, expect } from 'vitest';
import { splitSyllables, ipaToCodes, applyLyrics, espeakIpa, phonemizeWord, englishIpaToCodes } from '../tools/phonemize';
import { parseMidi, writeMidi } from '../src/midi';
import type { Song } from '../src/types';
import { PHONEMES } from "../src/phonemes";
import { spawnSync } from 'node:child_process';
import { readFileSync } from "node:fs";
import { fileURLToPath } from 'node:url';

let midiReady = true;
try { parseMidi(writeMidi({ tracks: [], duration: 0 })); } catch (e) { if (/not implemented/.test(String(e))) midiReady = false; }
const hasEspeak = spawnSync('espeak-ng', ['--version']).status === 0;

// Swappable fake: real espeak when SUPERLITE_REAL=1, else a fixed dictionary.
const FAKE: Record<string, string[]> = {
  silent: ['S', 'AY', 'L', 'AH', 'N', 'T'],
  night: ['N', 'AY', 'T'],
};
function pw(): (w: string) => string[] {
  if (process.env.SUPERLITE_REAL === '1') return (w) => phonemizeWord(w, 'en');
  return (w) => FAKE[w.toLowerCase()] ?? ['AA'];
}

const song = (n: number): Song => ({
  tracks: [{ name: 'S', notes: Array.from({ length: n }, (_, i) => ({ pitch: 60, start: i, dur: 1, phonemes: [] })) }],
  duration: n,
});

describe('splitSyllables', () => {
  it('examples', () => {
    expect(splitSyllables(['S', 'AY', 'L', 'AH', 'N', 'T'], 2)).toEqual([['S', 'AY'], ['L', 'AH', 'N', 'T']]);
    expect(splitSyllables(['HH', 'OW', 'L', 'IY'], 3)).toEqual([['HH', 'OW'], ['L', 'IY'], ['IY']]);
  });
  it('test_two_consonants_between', () => {
    expect(splitSyllables(['AA', 'N', 'T', 'AA'], 2)).toEqual([['AA', 'N'], ['T', 'AA']]);
  });
  it('test_more_vowels', () => {
    expect(splitSyllables(['AA', 'B', 'IY', 'D', 'UW'], 2)).toEqual([['AA'], ['B', 'IY', 'D', 'UW']]);
  });
  it('adjacent vowels split between them; count 1 keeps all', () => {
    expect(splitSyllables(['AA', 'IY'], 2)).toEqual([['AA'], ['IY']]);
    expect(splitSyllables(['S', 'AY'], 1)).toEqual([['S', 'AY']]);
  });
  it('no vowels', () => {
    expect(splitSyllables(['S', 'T'], 2)).toEqual([['S', 'T'], ['AA']]);
  });
});

describe('ipaToCodes', () => {
  it('basic', () => {
    expect(ipaToCodes('ˈnaɪt')).toEqual(['N', 'AY', 'T']);
    expect(ipaToCodes('θˈɔːt')).toEqual(['TH', 'AO', 'T']);
    expect(ipaToCodes('sˈaɪlənt')).toEqual(['S', 'AY', 'L', 'AH', 'N', 'T']);
  });
  it('affricates and tie bars', () => {
    expect(ipaToCodes('tʃ')).toEqual(['CH']);
    expect(ipaToCodes('t͡ʃ')).toEqual(['CH']);
    expect(ipaToCodes('dʒ')).toEqual(['JH']);
    expect(ipaToCodes('tsaɪt')).toEqual(['T', 'S', 'AY', 'T']);
    expect(ipaToCodes('pfɛ')).toEqual(['P', 'F', 'EH']);
  });
  it('german and swedish', () => {
    expect(ipaToCodes('ɡɾˈyːn')).toEqual(['G', 'R', 'UE', 'N']);
    expect(ipaToCodes('ʃˈøːn')).toEqual(['SH', 'OE', 'N']);
    expect(ipaToCodes('bˈɔømə')).toEqual(['B', 'OY', 'M', 'AH']);
    expect(ipaToCodes('fˈœnstər')).toEqual(['F', 'OE', 'N', 'S', 'T', 'AH', 'R']);
    expect(ipaToCodes('sxˈʉk')).toEqual(['S', 'HH', 'UE', 'K']);
    expect(ipaToCodes('ˈɪç')).toEqual(['IH', 'HH']);
    expect(ipaToCodes('tˈanənbˌaʊm')).toEqual(['T', 'AA', 'N', 'AH', 'N', 'B', 'AW', 'M']);
    expect(ipaToCodes('pfˈɛfɜ')).toEqual(['P', 'F', 'EH', 'F', 'ER']);
    expect(ipaToCodes('rˈɪŋ')).toEqual(['R', 'IH', 'NG']);
    expect(ipaToCodes('ʁɐ')).toEqual(['R', 'AH']);
  });
  it('diphthongs', () => {
    expect(ipaToCodes('eɪ oʊ əʊ ɔɪ')).toEqual(['EY', 'OW', 'OW', 'OY']);
  });
  it('unknown symbol skipped with stderr warning', () => {
    const orig = process.stderr.write.bind(process.stderr);
    let out = '';
    (process.stderr as any).write = (s: any) => { out += String(s); return true; };
    try { expect(ipaToCodes('aʘb')).toEqual(['AA', 'B']); } finally { process.stderr.write = orig; }
    expect(out).toContain('ʘ');
  });
});

describe('applyLyrics', () => {
  it('assigns syllables to notes in order', () => {
    const out = applyLyrics(song(3), 'S: Si-lent night', (w) => FAKE[w.toLowerCase()] ?? ['AA']);
    expect(out.tracks[0].notes.map((n) => n.phonemes)).toEqual([['S', 'AY'], ['L', 'AH', 'N', 'T'], ['N', 'AY', 'T']]);
  });
  it('word phonemized without hyphens, punctuation stripped', () => {
    const seen: string[] = [];
    const out = applyLyrics(song(3), 'S: Si-lent night,', (w) => { seen.push(w); return FAKE[w.toLowerCase()] ?? ['AA']; });
    expect(seen).toEqual(['Silent', 'night']);
    expect(out.tracks[0].notes.map((n) => n.phonemes)).toEqual([['S', 'AY'], ['L', 'AH', 'N', 'T'], ['N', 'AY', 'T']]);
  });
  it('test_word_continues_across_spaced_holds', () => {
    const seen: string[] = [];
    const out = applyLyrics(song(7), 'S: Al-_ _ le-_ lu- ia!', (w) => { seen.push(w); return ['AA', 'L', 'EY', 'L', 'UW', 'Y', 'AA']; });
    expect(seen).toEqual(['Alleluia']);
    expect(out.tracks[0].notes.map((n) => n.phonemes.join(''))).toEqual(['AA', 'AA', 'AA', 'LEY', 'EY', 'LUW', 'YAA']);
  });
  it('does not mutate input; uses time order', () => {
    const s = song(2);
    s.tracks[0].notes.reverse();
    const out = applyLyrics(s, 'S: silent night', pw());
    expect(s.tracks[0].notes[0].phonemes).toEqual([]);
    const byStart = [...out.tracks[0].notes].sort((a, b) => a.start - b.start);
    expect(byStart[0].phonemes.length).toBeGreaterThan(0);
    expect(byStart[0].start).toBe(0);
  });
  it('test_melisma', () => {
    const out = applyLyrics(song(3), 'S: night _ _', (w) => FAKE[w] ?? ['AA']);
    expect(out.tracks[0].notes.map((n) => n.phonemes)).toEqual([['N', 'AY', 'T'], ['AY'], ['AY']]);
  });
  it('held syllable inside a word: Si-_-lent phonemizes Silent, holds the first vowel', () => {
    const seen: string[] = [];
    const out = applyLyrics(song(4), 'S: Si-_-lent night', (w) => { seen.push(w); return FAKE[w.toLowerCase()] ?? ['AA']; });
    expect(seen).toEqual(['Silent', 'night']);
    expect(out.tracks[0].notes.map((n) => n.phonemes)).toEqual([['S', 'AY'], ['AY'], ['L', 'AH', 'N', 'T'], ['N', 'AY', 'T']]);
  });
  it('part letters pick tracks; comments and blanks ignored; errors', () => {
    const two: Song = { tracks: [song(1).tracks[0], { name: 'A', notes: [{ pitch: 55, start: 0, dur: 1, phonemes: [] }] }], duration: 1 };
    const out = applyLyrics(two, '# c\n\nA: night\n', (w) => FAKE[w] ?? ['AA']);
    expect(out.tracks[0].notes[0].phonemes).toEqual([]);
    expect(out.tracks[1].notes[0].phonemes).toEqual(['N', 'AY', 'T']);
    expect(() => applyLyrics(two, 'T: night', pw())).toThrow(/track/);
    expect(() => applyLyrics(two, 'X: night', pw())).toThrow(/line 1/);
  });
});

describe('review regressions', () => {
  it('every emittable code is a PHONEMES key and in the plan list', () => {
    const plan = "AA AE AH AO AW AY EH ER EY IH IY OW OY UH UW UE OE B CH D DH F G HH JH K L M N NG P R S SH T TH V W Y Z ZH".split(" ");
    const src = readFileSync(fileURLToPath(new URL("../tools/phonemize.ts", import.meta.url)), "utf8");
    const block = src.slice(src.indexOf("const IPA"), src.indexOf("const SKIP"));
    const emitted = new Set([...block.matchAll(/'([A-Z]{1,2})'/g)].map((m) => m[1]));
    expect(emitted.size).toBeGreaterThan(30);
    for (const c of emitted) { expect(plan).toContain(c); expect(PHONEMES[c]).toBeDefined(); }
  });
  it('NFD and NFC input and curly apostrophes reach the phonemizer normalized', () => {
    const seen: string[] = [];
    applyLyrics(song(3), "S: Bu\u0308ume do\u2019nt \u00e5\u00e4\u00f6\u00fc\u00df;rm", (w) => { seen.push(w); return ["AA"]; });
    expect(seen).toEqual(["B\u00fcume", "do'nt", "\u00e5\u00e4\u00f6\u00fc\u00dfrm"]);
  });
  it('chords share one syllable; order deterministic regardless of input order', () => {
    const mk = (order: number[]): Song => ({ duration: 2, tracks: [{ name: "S", notes: order.map((p, i) => ({ pitch: p, start: i < 2 ? 0 : 1, dur: 1, phonemes: [] })) }] });
    const a = applyLyrics(mk([60, 64, 62]), "S: night silent", (w) => FAKE[w] ?? ["AA"]);
    const ph = a.tracks[0].notes.map((n) => n.phonemes.join(" "));
    expect(ph).toEqual(["N AY T", "N AY T", "S AY L AH N T"]);
  });
  it('BOM tolerated', () => {
    expect(applyLyrics(song(1), "\uFEFFS: night", (w) => FAKE[w] ?? ["AA"]).tracks[0].notes[0].phonemes).toEqual(["N", "AY", "T"]);
  });
  it.skipIf(!hasEspeak)("shell metacharacters are safe as args", () => {
    expect(() => espeakIpa('a\';touch x"\u0024(id)', "en")).not.toThrow();
    expect(() => espeakIpa("-x", "en")).not.toThrow();
  });
  it("cli usage on bad args", () => {
    const tool = fileURLToPath(new URL("../tools/phonemize.ts", import.meta.url));
    const r = spawnSync("npx", ["tsx", tool], { encoding: "utf8" });
    expect(r.status).toBe(2);
    expect(r.stderr).toContain("usage");
    expect(r.stdout).toBe("");
  }, 60000);
});

describe('espeak', () => {
  it('test_espeak_missing', () => {
    expect(() => espeakIpa('night', 'en', 'no-such-espeak-binary-xyz')).toThrow('espeak-ng not found');
  });
  it.skipIf(!hasEspeak)('real espeak output', () => {
    expect(phonemizeWord('night', 'en')).toEqual(['N', 'AY', 'T']);
  });
});

describe('english dictionary (CMUdict)', () => {
  const ph = (w: string, n?: number) => phonemizeWord(w, 'en', n).join(' ');
  it('dictionary pronunciations, stress stripped, case-insensitive', () => {
    expect(ph('a')).toBe('AH');
    expect(ph('fair')).toBe('F EH R');
    expect(ph('God')).toBe('G AA D');
    expect(ph('delight')).toBe('D IH L AY T');
    expect(phonemizeWord('fair', 'en-us').join(' ')).toBe('F EH R');
  });
  it('sung-form override: and is AE N D, not the weak AH N D', () => {
    expect(ph('and')).toBe('AE N D');
  });
  it('archaic contractions espeak gets wrong are overrides', () => {
    expect(ph("heav'nly")).toBe('HH EH V N L IY');
    expect(ph("e'en")).toBe('IY N');
    expect(ph('eventide')).toBe('IY V AH N T AY D');
    expect(ph("th'angelic")).toBe('DH AE N JH EH L IH K');
  });
  it('test_alleluia_sung_ah_lay_loo_ya', () => {
    expect(ph('Alleluia')).toBe('AA L EY L UW Y AA');
    expect(splitSyllables(['AA', 'L', 'EY', 'L', 'UW', 'Y', 'AA'], 4).map((x) => x.join(''))).toEqual(['AA', 'LEY', 'LUW', 'YAA']);
  });
  it('variant whose vowel count matches the sung syllables', () => {
    expect(ph('our', 1)).toBe('AW R');
    expect(ph('our', 2)).toBe('AW ER');
  });
  it.skipIf(!hasEspeak)("words missing from the dictionary fall back to espeak en-us", () => {
    expect(ph("o'er")).toBe('OW R');
  });
  it('weak vowel ᵻ is IH; the flap is T only in the English fallback', () => {
    expect(ipaToCodes('ɹᵻdʒˈɔɪs')).toEqual(['R', 'IH', 'JH', 'OY', 'S']);
    expect(englishIpaToCodes('bjˈuːɾi')).toEqual(['B', 'Y', 'UW', 'T', 'IY']);
    expect(ipaToCodes('ɾ')).toEqual(['R']);
  });
});

describe('cli', () => {
  it.skipIf(!midiReady || !hasEspeak)('test_cli_roundtrip', async () => {
    const { mkdtempSync, writeFileSync } = await import('node:fs');
    const { tmpdir } = await import('node:os');
    const { join } = await import('node:path');
    const dir = mkdtempSync(join(tmpdir(), 'phon-'));
    writeFileSync(join(dir, 'in.mid'), writeMidi(song(3)));
    writeFileSync(join(dir, 'l.txt'), 'S: Si-lent night\n');
    const tool = fileURLToPath(new URL('../tools/phonemize.ts', import.meta.url));
    const r = spawnSync('npx', ['tsx', tool, join(dir, 'in.mid'), join(dir, 'l.txt'), '--lang', 'en'], { encoding: 'buffer' });
    expect(r.status).toBe(0);
    const out = parseMidi(new Uint8Array(r.stdout));
    expect(out.tracks[0].notes.map((n) => n.phonemes.join(' '))).toEqual(['S AY', 'L AH N T', 'N AY T']);
  }, 60000);
});

describe('lyrics follow the soprano', () => {
  const sp = (pitch: number, start: number, dur = 1) => ({ pitch, start, dur, phonemes: [] as string[] });
  const fake = (w: string) => ({ si: ['S', 'IY'], la: ['L', 'AA'], mo: ['M', 'OW'] } as Record<string, string[]>)[w] ?? ['AA'];
  const four = (alto: ReturnType<typeof sp>[]): Song => ({ duration: 3, tracks: [
    { name: 'Soprano', notes: [sp(72, 0), sp(71, 1), sp(72, 2)] }, { name: 'Alto', notes: alto },
    { name: 'Tenor', notes: [sp(60, 0, 3)] }, { name: 'Bass', notes: [] },
  ] });
  it('parts without a line take the soprano syllable at each note start; a second note in one soprano note continues the vowel', () => {
    const r = applyLyrics(four([sp(64, 0), sp(62, 0.5, 0.5), sp(64, 1), sp(65, 2)]), 'S: si la mo', fake);
    expect(r.tracks[1].notes.map((x) => x.phonemes)).toEqual([['S', 'IY'], ['IY'], ['L', 'AA'], ['M', 'OW']]);
  });
  it('a held note spanning several soprano syllables is re-sung on the same pitch for each one', () => {
    const r = applyLyrics(four([sp(64, 0), sp(64, 1), sp(65, 2)]), 'S: si la mo', fake);
    expect(r.tracks[2].notes.map((x) => `${x.pitch}@${x.start}+${x.dur}:${x.phonemes.join('')}`)).toEqual(['60@0+1:SIY', '60@1+1:LAA', '60@2+1:MOW']);
  });
  it('a soprano hold (_) inside a held note does not split it', () => {
    const r = applyLyrics(four([sp(64, 0), sp(64, 1), sp(65, 2)]), 'S: si _ mo', fake);
    expect(r.tracks[2].notes.map((x) => `${x.start}+${x.dur}:${x.phonemes.join('')}`)).toEqual(['0+2:SIY', '2+1:MOW']);
  });
  it('a part with its own line keeps it', () => {
    const r = applyLyrics(four([sp(64, 0), sp(64, 1), sp(65, 2)]), 'S: si la mo\nA: mo mo mo', fake);
    expect(r.tracks[1].notes.map((x) => x.phonemes)).toEqual([['M', 'OW'], ['M', 'OW'], ['M', 'OW']]);
  });
});

describe('ipaToCodes skips marks', () => {
  it('aspiration and glottal-stop marks are dropped silently', () => {
    expect(ipaToCodes('pʰa?a')).toEqual(['P', 'AA', 'AA']);
  });
});

describe('sung forms for Latin and Hebrew names (2026-12-12 timing round)', () => {
  it('Deo is sung "day-oh", not espeak\'s English "dee-oh"', () => expect(phonemizeWord('Deo', 'en', 2)).toEqual(['D', 'EY', 'OW']));
  it('Emmanuel is sung "eh-man-you-el", not CMUdict\'s reduced "ih-man-yu-ul"', () =>
    expect(phonemizeWord('Emmanuel', 'en', 4)).toEqual(['EH', 'M', 'AE', 'N', 'Y', 'UW', 'EH', 'L']));
});

describe('contractions espeak gets wrong (library scan 2026-12-12)', () => {
  it("heav'n is sung 'hev-n', not 'heev-n'", () => expect(phonemizeWord("heav'n", 'en', 1)).toEqual(['HH', 'EH', 'V', 'N']));
  it("ris'n is sung 'riz-n', not 'riss-n'", () => expect(phonemizeWord("ris'n", 'en', 1)).toEqual(['R', 'IH', 'Z', 'N']));
  it("far-off is sung 'far-off', not 'fa-roff'", () => expect(phonemizeWord('faroff', 'en', 2)).toEqual(['F', 'AA', 'R', 'AO', 'F']));
});

it('excelsis is sung church-Latin "ek-shel-sis"', () => expect(phonemizeWord('excelsis', 'en', 3)).toEqual(['EH', 'K', 'SH', 'EH', 'L', 'S', 'IH', 'S']))
it('a-shining is sung "uh-shining", not "ash-ining"', () => expect(phonemizeWord('ashining', 'en', 3)).toEqual(['AH', 'SH', 'AY', 'N', 'IH', 'NG']))
