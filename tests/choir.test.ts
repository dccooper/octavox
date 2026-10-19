import { describe, it, expect } from 'vitest';
import { DOLLS, foldIntoRange, allocate } from '../src/choir';
import type { Song, Track, Note } from '../src/types';

const n = (pitch: number, start = 0): Note => ({ pitch, start, dur: 0.5, phonemes: ['AA'] });
const tr = (name: string, pitches: number[]): Track => ({ name, notes: pitches.map((p, i) => n(p, i)) });
const song = (tracks: Track[]): Song => ({ tracks, duration: 10 });

describe('foldIntoRange', () => {
  it('examples', () => {
    expect(foldIntoRange(36, 40, 60)).toBe(48);
    expect(foldIntoRange(84, 61, 81)).toBe(72);
    expect(foldIntoRange(50, 40, 60)).toBe(50);
  });
});

describe('DOLLS', () => {
  it('order and data', () => {
    expect(DOLLS.map((d) => d.name)).toEqual(['Boulder', 'Fennimore', 'Quill', 'Marguerite', 'Juniper', 'Wren', 'Clementine', 'Tinsel']);
    expect(DOLLS.map((d) => d.part)).toEqual(['B', 'B', 'T', 'T', 'A', 'A', 'S', 'S']);
    // uniform vocal tract: fitted to the Choir reference recording (dolls differ by pitch only)
    expect(DOLLS.map((d) => d.formantScale)).toEqual([1, 1, 1, 1, 1, 1, 1, 1]);
    expect(DOLLS[7]).toMatchObject({ voice: 'soprano', low: 61, high: 81 });
  });
});

describe('allocate', () => {
  it('four tracks', () => {
    const r = allocate(song([tr('S', [84, 70]), tr('A', [65]), tr('T', [60]), tr('B', [36, 50])]));
    expect(Object.keys(r).sort()).toEqual(DOLLS.map((d) => d.name).sort());
    expect(r.Tinsel.map((x) => x.pitch)).toEqual([72, 70]);
    expect(r.Clementine.map((x) => x.pitch)).toEqual([72, 70]);
    expect(r.Boulder.map((x) => x.pitch)).toEqual([48, 50]);
    expect(r.Fennimore.map((x) => x.pitch)).toEqual([48, 50]);
  });
  it('test_named_parts', () => {
    const r = allocate(song([tr('Bass', [50]), tr('Tenor', [60]), tr('Alto', [65]), tr('Soprano', [72])]));
    expect(r.Boulder[0].pitch).toBe(50);
    expect(r.Quill[0].pitch).toBe(60);
    expect(r.Juniper[0].pitch).toBe(65);
    expect(r.Tinsel[0].pitch).toBe(72);
  });
  it('test_unnamed', () => {
    const r = allocate(song([tr('', [72]), tr('', [65]), tr('', [60]), tr('', [50])]));
    expect(r.Tinsel[0].pitch).toBe(72);
    expect(r.Wren[0].pitch).toBe(65);
    expect(r.Marguerite[0].pitch).toBe(60);
    expect(r.Boulder[0].pitch).toBe(50);
  });
  it('test_three_tracks', () => {
    const r = allocate(song([tr('', [72]), tr('', [65]), tr('', [50])]));
    expect(r.Tinsel).toHaveLength(1);
    expect(r.Wren).toHaveLength(1);
    expect(r.Quill).toHaveLength(1);
    expect(r.Boulder).toEqual([]);
    expect(r.Fennimore).toEqual([]);
  });
  it('test_all_in_range', () => {
    const ps = Array.from({ length: 100 }, (_, i) => 10 + i);
    const r = allocate(song([tr('S', ps), tr('A', ps), tr('T', ps), tr('B', ps)]));
    for (const d of DOLLS) {
      expect(r[d.name]).toHaveLength(100);
      for (const x of r[d.name]) expect(x.pitch >= d.low && x.pitch <= d.high).toBe(true);
    }
  });
  it('copies notes', () => {
    const s = song([tr('S', [72]), tr('A', []), tr('T', []), tr('B', [])]);
    const r = allocate(s);
    expect(r.Tinsel[0]).not.toBe(s.tracks[0].notes[0]);
    expect(r.Tinsel[0]).not.toBe(r.Clementine[0]);
    r.Tinsel[0].phonemes.push('X');
    expect(s.tracks[0].notes[0].phonemes).toEqual(['AA']);
    expect(r.Clementine[0].phonemes).toEqual(['AA']);
  });
  it('skips empty tracks for order mapping', () => {
    const r = allocate(song([tr('', []), tr('', [72]), tr('', [65])]));
    expect(r.Tinsel[0].pitch).toBe(72);
    expect(r.Wren[0].pitch).toBe(65);
  });

  it('matches German and abbreviated names; first of duplicate parts wins', () => {
    const r = allocate(song([tr('Sopran', [72]), tr('Alt', [65]), tr('Tenor', [60]), tr('Bass', [50])]));
    expect([r.Tinsel[0].pitch, r.Juniper[0].pitch, r.Quill[0].pitch, r.Boulder[0].pitch]).toEqual([72, 65, 60, 50]);
    const a = allocate(song([tr('B.', [50]), tr('T.', [60]), tr('A.', [65]), tr('S.', [72])]));
    expect([a.Tinsel[0].pitch, a.Juniper[0].pitch, a.Quill[0].pitch, a.Boulder[0].pitch]).toEqual([72, 65, 60, 50]);
    const d = allocate(song([tr('Soprano 1', [72]), tr('Soprano 2', [64]), tr('Alto', [65])]));
    expect(d.Tinsel.map((x) => x.pitch)).toEqual([72]);
    expect(d.Juniper.map((x) => x.pitch)).toEqual([65]);
  });
});
