import { describe, expect, it, vi } from 'vitest';
import { inventory, linesToSongJson, main } from '../tools/lines';
import { parseSongJson } from '../tools/songjson';
import type { Lines } from '../tools/score';

// swappable fake reader: real readers only when SUPERLITE_REAL=1
const E: Lines = { title: 'T', composer: 'C', bpm: 90, lines: [{ id: '1', name: 'Sop', notes: [[72, 1], [0, 1], [76, 2]], lyrics: 'a b' }] };
const reader = async () => {
  if (process.env.SUPERLITE_REAL === '1') return undefined;
  return async () => E;
};
const two = (): Lines => ({ ...E, lines: [E.lines[0], { id: '2', name: 'Alt', notes: [[60, 1]], lyrics: '' }] });

describe('lines', () => {
  it('inventory', () => {
    const s = inventory(E);
    expect(s).toContain('1  Sop  range 72-76  notes 2  syllables 2  a b');
    expect(s.split('\n')[0]).toContain('T');
    expect(s.split('\n')[0]).toContain('90');
  });
  it('maps', () => {
    expect(linesToSongJson(E, { S: '1' }, { lang: 'it' })).toEqual({ title: 'T', lang: 'it', bpm: 90, parts: { S: { notes: [[72, 1], [0, 1], [76, 2]], lyrics: 'a b' } } });
  });
  it('test_unknown_line', () => { expect(() => linesToSongJson(E, { S: 'P9/1' })).toThrow('unknown line P9/1'); });
  it('test_s_required', () => { expect(() => linesToSongJson(E, { A: '1' })).toThrow('S part is required'); });
  it('test_trim', () => {
    const l: Lines = { ...E, lines: [
      { id: '1', name: 'a', notes: [[0, 1], [0, 1], [72, 1]], lyrics: 'x' },
      { id: '2', name: 'b', notes: [[0, 3], [60, 1]], lyrics: 'y' }] };
    const o = linesToSongJson(l, { S: '1', A: '2' });
    expect(o.parts.S!.notes).toEqual([[72, 1]]);
    expect(o.parts.A!.notes).toEqual([[0, 1], [60, 1]]);
  });
  it('test_transpose', () => {
    expect(linesToSongJson(E, { S: '1' }, { transpose: 12 }).parts.S!.notes).toEqual([[84, 1], [0, 1], [88, 2]]);
  });
  it('test_lyricless', () => {
    const o = linesToSongJson(two(), { S: '1', A: '2' });
    expect('lyrics' in o.parts.A!).toBe(false);
  });
  it('test_valid', () => {
    const o = linesToSongJson(two(), { S: '1', A: '2' });
    expect(parseSongJson(JSON.stringify(o)).parts.S).toBeTruthy();
  });
  it('test_cli_inventory', async () => {
    const w = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    try { await main(['x.abc'], await reader()); } finally { w.mockRestore(); }
    expect(await main(['x.abc'], await reader())).toContain('range 72-76');
  });
  it('cli map', async () => {
    const out = await main(['x.abc', '--map', 'S=1', '--transpose', '12', '--lang', 'fr'], await reader());
    expect(out).toBe(JSON.stringify(linesToSongJson(E, { S: '1' }, { transpose: 12, lang: 'fr' }), null, 2) + '\n');
  });
  it('empty title falls back to file name', async () => {
    const r = async () => ({ ...E, title: '' });
    expect(JSON.parse(await main(['a/rond.abc', '--map', 'S=1'], r)).title).toBe('rond');
  });
  it('bad map entry', async () => {
    await expect(main(['x.abc', '--map', 'S'], await reader())).rejects.toThrow('bad --map entry S');
  });
  it('unknown type', async () => {
    await expect(main(['x.pdf'])).rejects.toThrow('unknown score type .pdf');
  });
});
