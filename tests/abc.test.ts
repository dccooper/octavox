import { describe, it, expect } from 'vitest';
import { readAbc } from '../tools/abc';

const tune = (body: string, head = 'L:1/8\nK:C') => `X:1\nT:T\n${head}\n${body}`;
const notes = (body: string, head?: string) => readAbc(tune(body, head)).lines[0].notes;

describe('abc', () => {
  it('examples', () => {
    expect(readAbc('X:1\nT:Test\nC:Anon\nM:3/4\nL:1/4\nQ:1/4=90\nK:G\nB A G|d2 z|\nw:Si-lent night')).toEqual({
      title: 'Test', composer: 'Anon', bpm: 90,
      lines: [{ id: '1', name: '1', notes: [[71, 1], [69, 1], [67, 1], [74, 2], [0, 1]], lyrics: 'Si-lent night _' }],
    });
  });
  it('test_accidentals', () => {
    expect(notes('F', 'K:G')[0][0]).toBe(66);
    expect(notes('=F', 'K:G')[0][0]).toBe(65);
    expect(notes('^c c|c', 'L:1/8\nK:C').map(n => n[0])).toEqual([73, 73, 72]);
  });
  it('test_voices', () => {
    const r = readAbc('X:1\nT:T\nL:1/4\nV:S name="Soprano"\nV:A\nK:C\n[V:S]\nV:S\nC D\nw:la la\nV:A\nE F\n');
    expect(r.lines.map(l => [l.id, l.name])).toEqual([['S', 'Soprano'], ['A', 'A']]);
    expect(r.lines[0].lyrics).toBe('la la');
    expect(r.lines[1].lyrics).toBe('');
    expect(r.lines[1].notes).toEqual([[64, 1], [65, 1]]);
  });
  it('test_lengths', () => {
    expect(notes('A2 A/ A3/2 A/2').map(n => n[1])).toEqual([1, 0.25, 0.75, 0.25]);
  });
  it('test_octaves', () => {
    expect(notes('C, C c c\'').map(n => n[0])).toEqual([48, 60, 72, 84]);
  });
  it('test_tie', () => {
    expect(notes('A2-A2')).toEqual([[69, 2]]);
    expect(notes('A-|A B')).toEqual([[69, 1], [71, 0.5]]);
  });
  it('test_chord', () => {
    expect(notes('[CEG]2')).toEqual([[67, 1]]);
  });
  it('test_broken', () => {
    expect(notes('A>B').map(n => n[1])).toEqual([0.75, 0.25]);
    expect(notes('A<B').map(n => n[1])).toEqual([0.25, 0.75]);
  });
  it('test_triplet', () => {
    const ns = notes('(3ABC D');
    expect(ns).toHaveLength(4);
    expect(Math.abs(ns[0][1] + ns[1][1] + ns[2][1] - 1)).toBeLessThan(1e-9);
    expect(ns[3][1]).toBe(0.5);
  });
  it('test_lyric_symbols', () => {
    const l = (w: string, body = 'A B C D') => readAbc(tune(body, 'L:1/4\nK:C') + `\nw:${w}`).lines[0].lyrics;
    expect(l('a * c d')).toBe('a _ c d');
    expect(l('a~b c d')).toBe('ab c d _');
    expect(l('a _ c d')).toBe('a _ c d');
    expect(l('a - b | c d', 'A B C D E')).toBe('a-b c d _');
  });
  it('test_non_ascii_crlf', () => {
    const r = readAbc('X:1\r\nT:Café\r\nL:1/4\r\nK:C\r\nA B C\r\nw:é-ä å\r\n');
    expect(r.title).toBe('Café');
    expect(r.lines[0].notes).toHaveLength(3);
    expect(r.lines[0].lyrics).toBe('é-ä å');
  });
  it('test_minor_key', () => {
    expect(notes('B', 'K:Am')[0][0]).toBe(71);
    expect(notes('B', 'K:Dm')[0][0]).toBe(70);
    expect(notes('B', 'K:D dor')[0][0]).toBe(71);
  });
  it('test_tempo', () => {
    expect(readAbc(tune('A')).bpm).toBe(100);
    expect(readAbc(tune('A', 'Q:90\nK:C')).bpm).toBe(90);
  });
  it('test_empty_voice', () => {
    const r = readAbc('X:1\nV:S\nV:A\nK:C\nV:S\nC D\n');
    expect(r.lines.map(l => l.id)).toEqual(['S']);
    expect(readAbc('X:1\nK:C\n').lines).toEqual([]);
  });
  it('test_bad', () => {
    expect(() => readAbc('X:1\nT:x\nA B C')).toThrow('not an ABC tune');
  });
  it('test_open_hymnal_style', () => {
    // comment lines inside the tune, inline [V: id] switches, verse numbers, inline [Q:]
    const r = readAbc('X: 1\nT: T\nL: 1/4\nV: S1V1\nV: S2V1\nK: C\n%\n%%MIDI program 1 0\n% 1\n[V: S1V1] [Q:1/4=160] C D\nw: 1.~Hap- py\nw: 2.~Oth- er\n[V: S2V1] E, F,\n');
    expect(r.bpm).toBe(160);
    expect(r.lines.map(l => [l.id, l.notes.map(n => n[0]), l.lyrics])).toEqual([
      ['S1V1', [60, 62], 'Hap-py'],
      ['S2V1', [52, 53], ''],
    ]);
  });
});
