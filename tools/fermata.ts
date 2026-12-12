// Holds fermatas in a finished song .mid: notes sounding into each fermata point are held `hold` seconds
// longer and everything after moves later. Words (phonemes) stay on their notes.
// Usage: npx tsx tools/fermata.ts SONG.mid SCORE.mxl --bpm 80 [--beats 1] > OUT.mid
//   fermata points come from the score (any part), in beats, converted with --bpm.
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { parseMidi, writeMidi } from '../src/midi'
import type { Song } from '../src/types'
import { readMusicXml } from './musicxml'

const EPS = 1e-3

/** `at`: fermata times in seconds, each must be the end of a soprano note. */
export function addFermatas(song: Song, at: number[], hold: number): Song {
  const sopEnds = song.tracks[0].notes.map((n) => n.start + n.dur)
  for (const t of at) if (!sopEnds.some((e) => Math.abs(e - t) < EPS)) throw new Error(`no soprano note ends at ${t}s`)
  const times = [...new Set(at)]
  // every time point moves later by `hold` per fermata at or before it: a note ending on (or spanning) a fermata is held
  const moved = (t: number) => t + times.filter((f) => f <= t + EPS).length * hold
  const tracks = song.tracks.map((tr) => ({ name: tr.name, notes: tr.notes.map((n) => {
    const start = moved(n.start)
    return { ...n, phonemes: [...n.phonemes], start, dur: moved(n.start + n.dur) - start }
  }) }))
  return { tracks, duration: song.duration + times.length * hold }
}

function main(): void {
  const a = process.argv.slice(2)
  const opt = (k: string, d: number) => { const i = a.indexOf(k); return i >= 0 ? Number(a.splice(i, 2)[1]) : d }
  const bpm = opt('--bpm', NaN), beats = opt('--beats', 1)
  if (a.length !== 2 || !(bpm > 0)) { process.stderr.write('usage: fermata.ts SONG.mid SCORE.mxl --bpm N [--beats 1] > OUT.mid\n'); process.exit(2) }
  const spb = 60 / bpm
  const score = readMusicXml(new Uint8Array(readFileSync(a[1])))
  const at = [...new Set(score.lines.flatMap((l) => l.fermatas ?? []))].map((b) => b * spb)
  const song = addFermatas(parseMidi(new Uint8Array(readFileSync(a[0]))), at, beats * spb)
  process.stderr.write(`fermata: ${new Set(at).size} fermatas held +${beats} beat(s)\n`)
  process.stdout.write(Buffer.from(writeMidi(song)))
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main()
