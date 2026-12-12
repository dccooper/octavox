import { describe, it, expect } from 'vitest'
import { voice, tones, toSongJson } from '../tools/barbershop'
import { parseSongJson } from '../tools/songjson'
import type { Line } from '../tools/score'

const C = (at: number, root: number, kind: string, bass = root) => ({ at, root, kind, bass })
const pc = (p: number) => ((p % 12) + 12) % 12

describe('tones', () => {
  it('kinds to pitch classes; diminished is a diminished seventh', () => {
    expect(tones(C(0, 0, 'major'))).toEqual([0, 4, 7])
    expect(tones(C(0, 2, 'dominant'))).toEqual([2, 6, 9, 0])
    expect(tones(C(0, 9, 'minor-seventh'))).toEqual([9, 0, 4, 7])
    expect(tones(C(0, 1, 'diminished'))).toEqual([1, 4, 7, 10])
  })
})

describe('voice', () => {
  // C E G | rest | G held over C -> G7
  const melody: [number, number][] = [[60, 1], [64, 1], [67, 1], [0, 1], [67, 2]]
  const chords = [C(0, 0, 'major'), C(4, 0, 'major'), C(5, 7, 'dominant')]
  const v = voice(melody, chords)
  it('lead is the melody unchanged', () => expect(v.A).toEqual(melody))
  it('a chord change under a held melody note splits tenor, bari and bass, not the lead', () => {
    for (const p of ['S', 'T', 'B'] as const) expect(v[p].map(([, d]) => d)).toEqual([1, 1, 1, 1, 1, 1])
  })
  it('rests in the melody are rests in every part', () => { for (const p of ['S', 'T', 'B'] as const) expect(v[p][3][0]).toBe(0) })
  it('tenor above lead (<= 9 semitones), bass on the chord bass, every voice a chord tone, bari between bass and tenor', () => {
    const lead = (k: number) => [60, 64, 67, 0, 67, 67][k]
    const ch = [chords[0], chords[0], chords[0], null, chords[1], chords[2]]
    ch.forEach((c, k) => {
      if (!c) return
      const [s, t, b] = [v.S[k][0], v.T[k][0], v.B[k][0]]
      expect(s - lead(k)).toBeGreaterThan(0); expect(s - lead(k)).toBeLessThanOrEqual(9)
      const fifth = tones(c).length === 4 && pc(lead(k)) === c.root ? tones(c)[2] : c.bass
      expect(pc(b)).toBe(fifth)
      for (const p of [s, t, b]) expect(tones(c)).toContain(pc(p))
      expect(t).toBeGreaterThan(b); expect(t).toBeLessThan(s)
    })
  })
  it('a seventh chord gets all four notes when the lead sings a chord tone', () => {
    const k = 5
    expect(new Set([v.S[k][0], v.A[4][0], v.T[k][0], v.B[k][0]].map(pc))).toEqual(new Set(tones(chords[2])))
  })
  it('bass and bari move to the nearest octave (no leaps over a fifth between the same chord)', () => {
    expect(Math.abs(v.B[1][0] - v.B[0][0])).toBeLessThanOrEqual(7)
  })
})

it('the bass keeps its own register when the melody leaps an octave (no octave jumps on one chord)', () => {
  const v = voice([[69, 1], [57, 1], [69, 1]], [C(0, 5, 'major')])
  expect(new Set(v.B.map(([p]) => p)).size).toBe(1)
})

it('bari stays within 12 below .. 8 above, and bass > 25 below the melody centre (the T and B dolls fold anything outside)', () => {
  const m: [number, number][] = [[57, 1], [72, 1], [74, 1], [60, 1], [57, 1]] // centre 65.5
  const v = voice(m, [C(0, 2, 'dominant'), C(2, 7, 'major'), C(3, 9, 'minor'), C(4, 4, 'dominant')])
  for (const [p] of v.T) { expect(p).toBeLessThanOrEqual(65.5 + 8); expect(p).toBeGreaterThanOrEqual(65.5 - 12) }
  for (const [p] of v.B) expect(p).toBeGreaterThan(65.5 - 25)
})

describe('toSongJson', () => {
  const line: Line = { id: 'P1/1', name: 'P1', notes: [[72, 1], [76, 2], [0, 1], [79, 1], [77, 1]], lyrics: 'Sweet Ad-el-ine,',
    chords: [C(0, 0, 'major'), C(2, 7, 'dominant'), C(4, 0, 'major')] }
  const sj = toSongJson('Test', line, 90)
  it('lead centred on MIDI 64, all four parts, valid .song.json', () => {
    const ps = sj.parts.A!.notes.filter(([p]) => p).map(([p]) => p)
    expect(Math.abs((Math.min(...ps) + Math.max(...ps)) / 2 - 64)).toBeLessThanOrEqual(0.5)
    expect(Object.keys(sj.parts).sort()).toEqual(['A', 'B', 'S', 'T'])
    expect(() => parseSongJson(JSON.stringify(sj))).not.toThrow()
    expect(sj.bpm).toBe(90)
  })
  it('split notes hold in the harmony parts ("Ad-_-el-ine,"); the lead keeps the words', () => {
    expect(sj.parts.A!.lyrics).toBe('Sweet Ad-el-ine,')
    expect(sj.parts.S!.lyrics).toBe('Sweet Ad-_-el-ine,')
  })
})

describe('review fixes', () => {
  it('a high tenor does not double the bass on a four-note chord: lead holds G over G7 after a high tenor', () => {
    // C chord with lead G4 pushes the tenor up to E5; then G7 with lead G: tenor must not take D (the bass's fifth)
    const v = voice([[72, 1], [67, 1]], [C(0, 0, 'major'), C(1, 7, 'dominant')])
    const k = 1
    expect(new Set([v.S[k][0], 67, v.T[k][0], v.B[k][0]].map(pc))).toEqual(new Set([7, 11, 2, 5]))
  })
  it('tenor: on the first note the lowest chord tone above the lead, then the one nearest the previous tenor (smooth)', () => {
    const v = voice([[60, 1], [64, 1]], [C(0, 0, 'major')])
    expect(v.S[0][0]).toBe(64) // E above C
    expect(v.S[1][0]).toBe(67) // G (nearest 64 among G67, C72)
  })
  it('extended kinds map to their four-note core; "none" (N.C.) keeps the previous chord', () => {
    expect(tones(C(0, 0, 'major-ninth'))).toEqual([0, 4, 7, 11])
    expect(tones(C(0, 0, 'minor-ninth'))).toEqual([0, 3, 7, 10])
    expect(tones(C(0, 0, 'augmented-seventh'))).toEqual([0, 4, 8, 10])
    expect(tones(C(0, 0, 'suspended-second'))).toEqual([0, 2, 7])
    expect(tones(C(0, 0, 'power'))).toEqual([0, 7])
    const v = voice([[64, 1], [64, 1]], [C(0, 0, 'major'), C(1, 0, 'none')])
    expect(v.B[1][0]).toBe(v.B[0][0])
  })
})
