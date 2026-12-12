import { describe, it, expect } from 'vitest';
import { parseSongJson, songJsonToSong, songJsonLyrics } from '../tools/songjson.js';

const base = '{"title":"T","lang":"en","bpm":60,"parts":{"S":{"notes":[[60,1],[0,1],[62,2]],"lyrics":"Hel-lo"}}}';
const mk = (parts: unknown, extra: object = {}) => JSON.stringify({ title: 'T', lang: 'en', bpm: 60, parts, ...extra });

describe('songjson', () => {
  it('examples', () => {
    const s = parseSongJson(base);
    expect(s).toEqual({ title: 'T', lang: 'en', bpm: 60, parts: { S: { notes: [[60, 1], [0, 1], [62, 2]], lyrics: 'Hel-lo' } } });
    expect(songJsonToSong(s)).toEqual({ duration: 4, tracks: [{ name: 'Soprano', notes: [{ pitch: 60, start: 0, dur: 1, phonemes: [] }, { pitch: 62, start: 2, dur: 2, phonemes: [] }] }] });
    expect(songJsonLyrics(s)).toBe('# T\nS: Hel-lo\n');
  });
  it('test_count_mismatch', () => {
    expect(() => parseSongJson(mk({ S: { notes: [[60, 1], [62, 1], [64, 1]], lyrics: 'a b' } }))).toThrow(/S.*2 syllables for 3 notes/);
  });
  it('test_hold_counts', () => {
    expect(() => parseSongJson(mk({ S: { notes: [[60, 1], [60, 1]], lyrics: 'night _' } }))).not.toThrow();
  });
  it('test_bad_pitch', () => {
    expect(() => parseSongJson(mk({ S: { notes: [[128, 1]] } }))).toThrow('S note 1: pitch 128');
  });
  it('test_bad_beats', () => {
    expect(() => parseSongJson(mk({ S: { notes: [[60, 0]] } }))).toThrow(/beats/);
  });
  it('test_unknown_part', () => {
    expect(() => parseSongJson(mk({ S: { notes: [[60, 1]] }, X: { notes: [[60, 1]] } }))).toThrow(/unknown part X/);
  });
  it('test_missing_s', () => {
    expect(() => parseSongJson(mk({ A: { notes: [[60, 1]] } }))).toThrow('S part is required');
  });
  it('test_parts_order', () => {
    const n = { notes: [[60, 1]] };
    const s = parseSongJson(mk({ B: n, T: n, A: n, S: n }));
    expect(songJsonToSong(s).tracks.map(t => t.name)).toEqual(['Soprano', 'Alto', 'Tenor', 'Bass']);
  });
  it('test_lyricless_part', () => {
    const s = parseSongJson(mk({ S: { notes: [[60, 1]], lyrics: 'la' }, A: { notes: [[55, 1]] } }));
    expect(songJsonLyrics(s)).toBe('# T\nS: la\n');
  });
  it('test_not_json', () => {
    expect(() => parseSongJson('{nope')).toThrow(/not JSON/);
  });
  it('test_unicode_lyrics', () => {
    const s = parseSongJson(mk({ S: { notes: [[60, 1], [62, 1], [64, 1]], lyrics: 'Stil-le Nacht' } }, { lang: 'de' }));
    expect(songJsonLyrics(s)).toBe('# T\nS: Stil-le Nacht\n');
  });
  it('accepts CRLF and surrounding whitespace in lyrics', () => {
    const s = parseSongJson(mk({ S: { notes: [[60, 1], [62, 1]], lyrics: '  a\r\n b  ' } }));
    expect(songJsonLyrics(s)).toBe('# T\nS: a b\n');
  });
  it("punctuation-only tokens and heav'n count like applyLyrics", () => {
    expect(() => parseSongJson(mk({ S: { notes: [[60, 1], [62, 1], [64, 1]], lyrics: "heav'n, \u2014 glo-ry" } }))).not.toThrow();
    expect(() => parseSongJson(mk({ S: { notes: [[60, 1], [62, 1]], lyrics: "a , b" } }))).not.toThrow();
  });
  it("gap part keeps track index equal to part index", () => {
    const s = parseSongJson(mk({ S: { notes: [[60, 1]] }, T: { notes: [[50, 1]] } }));
    const tr = songJsonToSong(s).tracks;
    expect(tr.map((t) => t.name)).toEqual(["Soprano", "Alto", "Tenor"]);
    expect(tr[1].notes).toEqual([]);
  });
});
