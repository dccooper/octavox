// @ts-ignore
import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import { parseMidi } from '../src/midi';
import { PHONEMES } from '../src/phonemes';

const SONGS = ['silent-night', 'o-tannenbaum', 'helan-gar'];
const load = (n: string) => parseMidi(new Uint8Array(readFileSync(`songs/${n}.mid`)));

describe.each(SONGS)('%s', (name) => {
  const song = load(name);
  it('test_four_parts', () => {
    expect(song.tracks.length).toBe(4);
    expect(song.tracks.map((t) => t.name)).toEqual(['Soprano', 'Alto', 'Tenor', 'Bass']);
    for (const t of song.tracks) expect(t.notes.length).toBeGreaterThan(0);
  });
  it('test_lyrics_coverage', () => {
    const s = song.tracks[0].notes;
    expect(s.filter((n) => n.phonemes.length > 0).length / s.length).toBeGreaterThanOrEqual(0.9);
  });
  it('test_known_codes', () => {
    for (const t of song.tracks) for (const n of t.notes) for (const p of n.phonemes) expect(PHONEMES[p], p).toBeDefined();
  });
  it('test_ranges', () => {
    const s = song.tracks[0].notes;
    expect(s.filter((n) => n.pitch >= 60 && n.pitch <= 81).length / s.length).toBeGreaterThanOrEqual(0.9);
  });
});
