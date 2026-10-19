import { describe, it, expect } from 'vitest';
import { toSatb } from '../tools/import';
import type { Note, Song, Track } from '../src/types';

const n = (pitch: number, start: number, dur = 1): Note => ({ pitch, start, dur, phonemes: [] });
const tr = (name: string, notes: Note[]): Track => ({ name, notes });
const pitches = (t: Track) => t.notes.map((x) => `${x.pitch}@${x.start}`);

describe('toSatb', () => {
  it('4 single-voice tracks: ordered by mean pitch, renamed', () => {
    const s = toSatb({ duration: 1, tracks: [tr('t', [n(60, 0)]), tr('b', [n(48, 0)]), tr('s', [n(72, 0)]), tr('a', [n(65, 0)])] });
    expect(s.tracks.map((t) => t.name)).toEqual(['Soprano', 'Alto', 'Tenor', 'Bass']);
    expect(s.tracks.map((t) => t.notes[0].pitch)).toEqual([72, 65, 60, 48]);
  });

  it('4 tracks: chords inside a part keep only their top note', () => {
    const s = toSatb({ duration: 1, tracks: [tr('s', [n(72, 0)]), tr('a', [n(59, 0), n(67, 0), n(62, 0), n(64, 1)]), tr('t', [n(60, 0)]), tr('b', [n(48, 0)])] });
    expect(pitches(s.tracks[1])).toEqual(['67@0', '64@1']);
  });

  it('2 two-voice tracks: split by pitch (upper staff -> S/A, lower -> T/B)', () => {
    const s = toSatb({ duration: 2, tracks: [tr('lower', [n(48, 0), n(60, 0), n(50, 1), n(59, 1)]), tr('upper', [n(64, 0), n(72, 0), n(65, 1), n(71, 1)])] });
    expect(s.tracks.map(pitches)).toEqual([['72@0', '71@1'], ['64@0', '65@1'], ['60@0', '59@1'], ['48@0', '50@1']]);
  });

  it('single note while the other voice holds goes to the free voice', () => {
    // soprano holds 72 for 2 beats; alto moves 64 -> 62
    const s = toSatb({ duration: 2, tracks: [tr('u', [n(72, 0, 2), n(64, 0), n(62, 1)]), tr('l', [n(48, 0, 2), n(55, 0, 2)])] });
    expect(pitches(s.tracks[0])).toEqual(['72@0']);
    expect(pitches(s.tracks[1])).toEqual(['64@0', '62@1']);
  });

  it('single note with both voices free is a unison', () => {
    const s = toSatb({ duration: 1, tracks: [tr('u', [n(67, 0)]), tr('l', [n(48, 0), n(55, 0)])] });
    expect([pitches(s.tracks[0]), pitches(s.tracks[1])]).toEqual([['67@0'], ['67@0']]);
  });

  it('full score: tracks named Soprano/Alto/Tenor/Bass are taken, instruments and soloists dropped', () => {
    const s = toSatb({ duration: 1, tracks: [
      tr('Violin I', [n(76, 0)]), tr('Belinda', [n(74, 0)]), tr('Soprano', [n(72, 0)]), tr('Alto', [n(65, 0)]),
      tr('Tenor', [n(60, 0)]), tr(' Bass', [n(48, 0)]), tr(' Basso', [n(36, 0)]), tr('Harpsichord', [n(40, 0), n(52, 0)]),
    ] });
    expect(s.tracks.map((t) => t.name)).toEqual(['Soprano', 'Alto', 'Tenor', 'Bass']);
    expect(s.tracks.map((t) => t.notes[0].pitch)).toEqual([72, 65, 60, 48]);
  });

  it('leading silence (a solo before the chorus) is trimmed', () => {
    const s = toSatb({ duration: 50, tracks: [tr('s', [n(72, 46), n(74, 47)]), tr('a', [n(65, 46)]), tr('t', [n(60, 46.5)]), tr('b', [n(48, 46)])] });
    expect(pitches(s.tracks[0])).toEqual(['72@0', '74@1']);
    expect(pitches(s.tracks[2])).toEqual(['60@0.5']);
    expect(s.duration).toBe(4);
  });

  it('more than 2 notes together: highest and lowest kept', () => {
    const s = toSatb({ duration: 1, tracks: [tr('u', [n(72, 0), n(67, 0), n(64, 0)]), tr('l', [n(48, 0), n(55, 0)])] });
    expect([pitches(s.tracks[0]), pitches(s.tracks[1])]).toEqual([['72@0'], ['64@0']]);
  });
});
