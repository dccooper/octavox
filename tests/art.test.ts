import { describe, expect, it } from 'vitest';
import { ART, drawDoll, artCells } from '../src/art';

const NAMES = ['Boulder', 'Fennimore', 'Quill', 'Marguerite', 'Juniper', 'Wren', 'Clementine', 'Tinsel'];

function countOf(text: string, needle: string): number {
  return text.split(needle).length - 1;
}

describe('ART', () => {
  it('test_eight: keys equal the 8 doll names', () => {
    expect(Object.keys(ART).sort()).toEqual([...NAMES].sort());
  });

  it('test_slots: each doll has exactly one eye slot and one mouth slot', () => {
    for (const name of NAMES) {
      const text = ART[name].join('\n');
      expect(countOf(text, 'o o'), `${name} eye slot`).toBe(1);
      expect(countOf(text, 'M'), `${name} mouth slot`).toBe(1);
    }
  });

  it('test_distinct: no two dolls share identical lines', () => {
    const seen = new Set<string>();
    for (const name of NAMES) {
      const key = ART[name].join('\n');
      expect(seen.has(key), `${name} duplicates another doll`).toBe(false);
      seen.add(key);
    }
  });

  it('test_width: all lines of each doll have equal length', () => {
    for (const name of NAMES) {
      const lengths = new Set(ART[name].map((line) => line.length));
      expect(lengths.size, `${name} line widths`).toBe(1);
    }
  });
});

describe('ART v2 layout', () => {
  it('test_grid: every doll is 7 rows x 11 columns', () => {
    for (const name of NAMES) {
      expect(ART[name], name).toHaveLength(7);
      for (const line of ART[name]) expect([...line].length, `${name}: ${line}`).toBe(11);
    }
  });

  it('test_face_aligned: eyes on row 3 cols 4-6, mouth on row 4 col 5', () => {
    for (const name of NAMES) {
      expect([...ART[name][3]].slice(4, 7).join(''), name).toBe('o o');
      expect([...ART[name][4]][5], name).toBe('M');
    }
  });

  it('test_charset: ASCII, box drawing, block elements and middle dot only', () => {
    const ok = /^[\x20-\x7e─-╿▀-▟·]*$/;
    for (const name of NAMES) for (const line of ART[name]) expect(ok.test(line), `${name}: ${line}`).toBe(true);
  });
});

describe('drawDoll', () => {
  const mouthRow = (mouth: string, muted = false) => drawDoll('Tinsel', mouth, muted).split('\n')[4];

  it('maps mouth codes to glyphs', () => {
    expect(mouthRow('O')).toBe('  │  O  │  ');
    expect(mouthRow('o')).toBe('  │  o  │  ');
    expect(mouthRow('-')).toBe('  │  ─  │  ');
    expect(mouthRow('=')).toBe('  │  ═  │  ');
    expect(mouthRow('.')).toBe('  │  ·  │  ');
  });

  it('draws muted eyes and a blank mouth when muted', () => {
    const rows = drawDoll('Tinsel', 'O', true).split('\n');
    expect(rows[3]).toBe('  │ ─ ─ │  ');
    expect(rows[4]).toBe('  │     │  ');
  });

  it('joins lines with newlines', () => {
    expect(drawDoll('Tinsel', 'O', false).split('\n')).toHaveLength(ART.Tinsel.length);
  });

  it('throws Error("unknown doll") for an unknown name', () => {
    expect(() => drawDoll('Nobody', 'O', false)).toThrow(new Error('unknown doll'));
  });
});

// Phones without box-drawing glyphs in their monospace font fall back to a font with other widths;
// one fixed-width cell per character keeps the rows aligned anyway.
describe('artCells', () => {
  it('test_one_cell_per_char: 7 rows of 11 single-character cells for every doll', () => {
    for (const n of NAMES) {
      const rows = artCells(drawDoll(n, 'O', false));
      expect(rows).toHaveLength(7);
      for (const r of rows) { expect(r).toHaveLength(11); for (const ch of r) expect([...ch]).toHaveLength(1); }
    }
  });
});
