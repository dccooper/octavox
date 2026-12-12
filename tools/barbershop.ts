// Barbershop arranger: a lead sheet (melody + lyrics + chord symbols) -> four-part close harmony .song.json.
// Lead = melody (A), tenor above it (S), baritone fills the chord (T), bass on the chord bass (B). See docs/features/barbershop.md.
// Usage: npx tsx tools/barbershop.ts LEADSHEET.xml [--bpm N] [--title T] > NAME.song.json
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { readMusicXml } from './musicxml'
import type { Chord, Line } from './score'
import type { SongJson } from './songjson'

type N = [number, number]
const EPS = 1e-6
const pc = (p: number) => ((p % 12) + 12) % 12

// intervals in priority order for the baritone after the root: third, fifth, seventh (index 1, 2, 3)
const KINDS: Record<string, number[]> = {
  major: [0, 4, 7], minor: [0, 3, 7], augmented: [0, 4, 8], dominant: [0, 4, 7, 10], 'dominant-ninth': [0, 4, 7, 10],
  'major-seventh': [0, 4, 7, 11], 'minor-seventh': [0, 3, 7, 10], 'major-sixth': [0, 4, 7, 9], 'minor-sixth': [0, 3, 7, 9],
  'major-ninth': [0, 4, 7, 11], 'minor-ninth': [0, 3, 7, 10], 'augmented-seventh': [0, 4, 8, 10], 'suspended-second': [0, 2, 7], power: [0, 7],
  diminished: [0, 3, 6, 9], 'diminished-seventh': [0, 3, 6, 9], 'half-diminished': [0, 3, 6, 10], suspended: [0, 5, 7], 'suspended-fourth': [0, 5, 7],
}

/** Chord pitch classes: root, third, fifth, (seventh). 'diminished' is a diminished seventh (period sheet music). */
export function tones(c: Chord): number[] {
  const iv = KINDS[c.kind]
  if (!iv) throw new Error(`unknown chord kind '${c.kind}'`)
  return iv.map((i) => pc(c.root + i))
}

// the octave of pitch class `p` nearest `target`, inside [lo, hi] when possible
function near(p: number, target: number, lo = -Infinity, hi = Infinity): number {
  const base = target + ((pc(p) - pc(target) + 18) % 12) - 6 // within a tritone of target
  const cands = [base - 12, base, base + 12].filter((x) => x > lo && x < hi)
  return cands.length ? cands.reduce((a, b) => (Math.abs(b - target) < Math.abs(a - target) ? b : a)) : base
}

/** Voices every melody note; a chord change under a held melody note splits the three harmony parts. */
export function voice(melody: N[], chords: Chord[]): Record<'S' | 'A' | 'T' | 'B', N[]> {
  const out = { S: [] as N[], A: melody.map((n) => [...n] as N), T: [] as N[], B: [] as N[] }
  // 'none' (N.C.) keeps the previous chord
  const sorted = [...chords].sort((a, b) => a.at - b.at).reduce<Chord[]>((acc, c) => [...acc, c.kind === 'none' && acc.length ? { ...acc[acc.length - 1], at: c.at } : c], [])
  const at = (t: number) => sorted.filter((c) => c.at <= t + EPS).at(-1) ?? sorted[0]
  const sung = melody.filter(([p]) => p).map(([p]) => p)
  const mid = (Math.min(...sung) + Math.max(...sung)) / 2 // the bass register follows the song, not each lead note
  let t = 0
  let pS: number | null = null, pT: number | null = null, pB: number | null = null
  for (const [L, d] of melody) {
    if (!L) { for (const p of ['S', 'T', 'B'] as const) out[p].push([0, d]); t += d; continue }
    const cuts = [t, ...sorted.map((c) => c.at).filter((x) => x > t + EPS && x < t + d - EPS), t + d]
    for (let k = 0; k + 1 < cuts.length; k++) {
      const c = at(cuts[k])
      const ct = tones(c)
      const len = cuts[k + 1] - cuts[k]
      // bass: chord bass; lead on the root of a four-note chord -> bass on the fifth
      const bpc = ct.length === 4 && c.bass === c.root && pc(L) === c.root ? ct[2] : c.bass
      const B = near(bpc, pB ?? mid - 17, mid - 25, Math.min(mid - 6, L - 2))
      // tenor: a chord tone above the lead (at most 9 above, not the lead's pitch class), the lowest at first, then nearest the previous tenor
      // on a four-note chord the tenor avoids the bass's pitch class (else a tone goes missing) when it can
      const avoid = new Set([pc(L), ...(ct.length === 4 && ct.some((x) => x !== pc(L) && x !== pc(B)) ? [pc(B)] : [])])
      const above = ct.filter((x) => !avoid.has(x)).map((x) => L + ((x - pc(L) + 12) % 12 || 12)).filter((x) => x - L <= 9)
      const S = above.length ? above.reduce((a, b) => (Math.abs(b - (pS ?? L)) < Math.abs(a - (pS ?? L)) ? b : a)) : L + 12
      // baritone: the missing tone (third, seventh, fifth), else the root, between bass and tenor
      const have = new Set([pc(L), pc(S), pc(B)])
      const want = [ct[1], ct[3], ct[2]].filter((x) => x !== undefined && !have.has(x))
      const tpc = want[0] ?? ct[0]
      const top = Math.min(S, mid + 8.5), floor = Math.max(B, mid - 12.5) // the baritone doll's range
      let T = near(tpc, pT ?? L - 5, floor, top)
      if (T === L) T = near(tpc, L - 12, floor, Math.min(L, top)) // no unison with the lead
      out.S.push([S, len]); out.T.push([T, len]); out.B.push([B, len])
      pS = S; pT = T; pB = B
    }
    t += d
  }
  return out
}

// lyric pieces, one per sounding note: "Sweet Ad-el-ine," -> Sweet | Ad- | el- | ine,
const pieces = (lyrics: string) => lyrics.split(/\s+/).filter(Boolean).flatMap((w) => w.match(/[^-]+-?|-/g) ?? [])
const join = (ps: string[]) => ps.reduce((s, p, i) => (i === 0 ? p : s + (ps[i - 1].endsWith('-') ? '' : ' ') + p), '')

export function toSongJson(title: string, line: Line, bpm: number): SongJson {
  if (!line.chords?.length) throw new Error('lead sheet has no chord symbols')
  let lead = 0
  for (const [p, d] of line.notes) { if (p) break; lead += d }
  let cut = lead
  const melody: N[] = []
  for (const [p, d] of line.notes) { if (cut > EPS && !p) { cut -= d; continue } melody.push([p, d]) }
  const v = voice(melody, line.chords.map((c) => ({ ...c, at: c.at - lead })))
  const ps = melody.filter(([p]) => p).map(([p]) => p)
  const shift = Math.round(64 - (Math.min(...ps) + Math.max(...ps)) / 2)
  const words = pieces(line.lyrics)
  if (words.length !== ps.length) throw new Error(`${words.length} syllables for ${ps.length} melody notes`)
  // split counts: harmony notes per sounding melody note
  const held: string[] = []
  let j = 0, w = 0
  for (const [p, d] of melody) {
    let sum = 0, k = 0
    while (sum < d - EPS) sum += v.S[j++][1], k++
    if (!p) continue
    const word = words[w++]
    held.push(word, ...Array.from({ length: k - 1 }, () => (word.endsWith('-') ? '_-' : '_')))
  }
  const tr = (ns: N[]): N[] => ns.map(([p, d]) => [p ? p + shift : 0, d])
  const harm = join(held)
  return { title, lang: 'en', bpm, parts: {
    S: { notes: tr(v.S), lyrics: harm }, A: { notes: tr(v.A), lyrics: line.lyrics }, T: { notes: tr(v.T), lyrics: harm }, B: { notes: tr(v.B), lyrics: harm },
  } }
}

function main(): void {
  const a = process.argv.slice(2)
  const opt = (k: string) => { const i = a.indexOf(k); return i >= 0 ? a.splice(i, 2)[1] : undefined }
  const bpmArg = opt('--bpm'), title = opt('--title')
  if (a.length !== 1) { process.stderr.write('usage: barbershop.ts LEADSHEET.xml [--bpm N] [--title T] > NAME.song.json\n'); process.exit(2) }
  try {
    const score = readMusicXml(new Uint8Array(readFileSync(a[0])))
    const bpm = bpmArg === undefined ? score.bpm : Number(bpmArg)
    if (!(bpm > 0 && Number.isFinite(bpm))) throw new Error(`bad --bpm ${bpmArg}`)
    const line = score.lines.find((l) => l.chords?.length)
    if (!line) throw new Error('no line with chord symbols')
    const name = title ?? score.title.toLowerCase().replace(/(^|[\s,'"(])(\p{L})/gu, (_m, s: string, c: string) => s + c.toUpperCase())
    process.stdout.write(JSON.stringify(toSongJson(name, line, bpm), null, 1) + '\n')
  } catch (e) { process.stderr.write(`barbershop: ${(e as Error).message}\n`); process.exit(1) }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main()
