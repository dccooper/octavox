import { describe, expect, it } from 'vitest';
import { ART, drawDoll } from '../src/art';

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

describe('drawDoll', () => {
  it('draws the eyes and mouth glyph when not muted', () => {
    const out = drawDoll('Tinsel', 'O', false);
    expect(out).toContain('( o o )');
    expect(out).toContain('( O )');
  });

  it('draws muted eyes and a blank mouth when muted', () => {
    const out = drawDoll('Tinsel', 'O', true);
    expect(out).toContain('( - - )');
    expect(out).toContain('(   )');
  });

  it('joins lines with newlines', () => {
    expect(drawDoll('Tinsel', 'O', false).split('\n')).toHaveLength(ART.Tinsel.length);
  });

  it('throws Error("unknown doll") for an unknown name', () => {
    expect(() => drawDoll('Nobody', 'O', false)).toThrow(new Error('unknown doll'));
  });
});
