import { describe, it, expect } from 'vitest'
import { addFermatas } from '../tools/fermata'
import type { Song } from '../src/types'

const n = (start: number, dur: number, phonemes: string[] = []) => ({ pitch: 60, start, dur, phonemes })

describe('addFermatas', () => {
  const song: Song = { duration: 4, tracks: [
    { name: 'Soprano', notes: [n(0, 1, ['AA']), n(1, 1), n(2, 2)] },
    { name: 'Bass', notes: [n(0, 2), n(2, 1), n(3, 1)] },
  ] }
  it('notes ending at a fermata are held longer, everything after moves later, phonemes kept', () => {
    const out = addFermatas(song, [1], 0.5)
    expect(out.tracks[0].notes.map((x) => [x.start, x.dur])).toEqual([[0, 1.5], [1.5, 1], [2.5, 2]])
    expect(out.tracks[1].notes.map((x) => [x.start, x.dur])).toEqual([[0, 2.5], [2.5, 1], [3.5, 1]]) // spans the fermata: held too
    expect(out.tracks[0].notes[0].phonemes).toEqual(['AA'])
    expect(out.duration).toBe(4.5)
  })
  it('several fermatas add up; input untouched', () => {
    const out = addFermatas(song, [2, 1], 0.5)
    expect(out.tracks[0].notes.map((x) => x.start)).toEqual([0, 1.5, 3])
    expect(out.duration).toBe(5)
    expect(song.tracks[0].notes[1].start).toBe(1)
  })
  it('a fermata that matches no soprano note end is an error (wrong tempo or offset)', () =>
    expect(() => addFermatas(song, [1.3], 0.5)).toThrow(/1\.3/))
})
