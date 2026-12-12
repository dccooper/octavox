// MusicXML (score-partwise, .musicxml/.xml/.mxl) -> Lines. See docs/features/song-import.md.
import { inflateRawSync } from 'node:zlib'
import type { Chord, Line, Lines } from './score'

const NOT_XML = 'not a MusicXML score'
const DEFAULT_BPM = 100
const EPS = 1e-9
const STEP: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }
const ENTITY: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }

interface El { name: string; attrs: Record<string, string>; kids: El[]; text: string }

const decode = (s: string) => s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e: string) =>
  e[0] === '#' ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : (ENTITY[e] ?? m))

// ponytail: a small tag tokenizer, not a validating parser; DOCTYPE internal subsets are not supported.
function parseXml(src: string): El {
  const root: El = { name: '#root', attrs: {}, kids: [], text: '' }
  const stack = [root]
  const top = () => stack[stack.length - 1]
  let i = 0
  while (i < src.length) {
    const lt = src.indexOf('<', i)
    if (lt < 0) break
    if (lt > i) top().text += decode(src.slice(i, lt))
    if (src.startsWith('<!--', lt)) { const e = src.indexOf('-->', lt); if (e < 0) throw new Error(NOT_XML); i = e + 3; continue }
    if (src.startsWith('<![CDATA[', lt)) { const e = src.indexOf(']]>', lt); if (e < 0) throw new Error(NOT_XML); top().text += src.slice(lt + 9, e); i = e + 3; continue }
    const gt = src.indexOf('>', lt)
    if (gt < 0) throw new Error(NOT_XML)
    i = gt + 1
    const tag = src.slice(lt + 1, gt)
    if (tag[0] === '?' || tag[0] === '!') continue
    if (tag[0] === '/') { if (stack.length > 1) stack.pop(); continue }
    const m = /^([^\s/>]+)([\s\S]*?)(\/?)$/.exec(tag)
    if (!m) throw new Error(NOT_XML)
    const el: El = { name: m[1], attrs: {}, kids: [], text: '' }
    for (const a of m[2].matchAll(/([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) el.attrs[a[1]] = decode(a[2] ?? a[3])
    top().kids.push(el)
    if (!m[3]) stack.push(el)
  }
  return root
}

const kid = (e: El, n: string) => e.kids.find((k) => k.name === n)
const kids = (e: El, n: string) => e.kids.filter((k) => k.name === n)
const txt = (e: El | undefined) => (e ? e.text.trim() : '')
const findAll = (e: El, f: (k: El) => boolean): El[] => e.kids.flatMap((k) => (f(k) ? [k] : []).concat(findAll(k, f)))
const find = (e: El, n: string): El | undefined => { for (const k of e.kids) { if (k.name === n) return k; const f = find(k, n); if (f) return f } }

function unzip(b: Uint8Array): Map<string, Uint8Array> {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength)
  let e = b.length - 22
  while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--
  if (e < 0) throw new Error(NOT_XML)
  const out = new Map<string, Uint8Array>()
  let p = v.getUint32(e + 16, true)
  for (let n = v.getUint16(e + 10, true); n > 0; n--) {
    if (v.getUint32(p, true) !== 0x02014b50) throw new Error(NOT_XML)
    const method = v.getUint16(p + 10, true), csize = v.getUint32(p + 20, true)
    const nl = v.getUint16(p + 28, true), xl = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true), lo = v.getUint32(p + 42, true)
    const name = new TextDecoder().decode(b.subarray(p + 46, p + 46 + nl))
    const start = lo + 30 + v.getUint16(lo + 26, true) + v.getUint16(lo + 28, true)
    const raw = b.subarray(start, start + csize)
    out.set(name, method === 8 ? new Uint8Array(inflateRawSync(raw)) : raw)
    p += 46 + nl + xl + cl
  }
  return out
}

function xmlText(bytes: Uint8Array): string {
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) {
    const files = unzip(bytes)
    const c = files.get('META-INF/container.xml')
    const path = c ? find(parseXml(new TextDecoder().decode(c)), 'rootfile')?.attrs['full-path'] : undefined
    const f = (path && files.get(path)) || [...files].find(([n]) => /\.(xml|musicxml)$/i.test(n) && !n.startsWith('META-INF/'))?.[1]
    if (!f) throw new Error(NOT_XML)
    bytes = f
  }
  return new TextDecoder().decode(bytes).replace(/^﻿/, '')
}

interface Ent { p: number; d: number; lyric?: string; f?: boolean }

function lyricOf(n: El): string | undefined {
  const ly = kids(n, 'lyric').find((l) => (l.attrs.number ?? '1') === '1') ?? kids(n, 'lyric')[0]
  if (!ly) return undefined
  const t = kids(ly, 'text').map(txt).join('')
  if (!t) return '_'
  const s = txt(kid(ly, 'syllabic'))
  return s === 'begin' || s === 'middle' ? t + '-' : t
}

function joinLyrics(es: Ent[]): string {
  const snd = es.filter((e) => e.p > 0)
  if (!snd.some((e) => e.lyric !== undefined)) return ''
  let out = ''
  for (const e of snd) { const t = e.lyric ?? '_'; out += out && !out.endsWith('-') ? ' ' + t : t }
  return out
}

export function readMusicXml(bytes: Uint8Array): Lines {
  const text = xmlText(bytes)
  const root = kid(parseXml(text), 'score-partwise')
  if (!root) throw new Error(NOT_XML)
  const names = new Map(kids(kid(root, 'part-list') ?? root, 'score-part').map((s) => [s.attrs.id, txt(kid(s, 'part-name'))]))
  const tempo = findAll(root, (e) => e.name === 'sound' && !!e.attrs.tempo)[0]
  const bpm = tempo ? parseFloat(tempo.attrs.tempo) || DEFAULT_BPM : DEFAULT_BPM
  const lines: Line[] = []
  for (const part of kids(root, 'part')) {
    const voices = new Map<string, { es: Ent[]; end: number; last?: Ent }>()
    const voice = (id: string) => { let v = voices.get(id); if (!v) voices.set(id, (v = { es: [], end: 0 })); return v }
    let div = 1, cursor = 0
    const chords: Chord[] = []
    const pcOf = (e: El | undefined, step: string, alter: string) => e ? (((STEP[txt(kid(e, step))] ?? 0) + (parseFloat(txt(kid(e, alter))) || 0)) % 12 + 12) % 12 : undefined
    for (const m of kids(part, 'measure')) {
      let max = cursor
      for (const n of m.kids) {
        if (n.name === 'attributes') { const d = parseFloat(txt(kid(n, 'divisions'))); if (d > 0) div = d }
        else if (n.name === 'harmony') {
          const root = pcOf(kid(n, 'root'), 'root-step', 'root-alter')
          if (root !== undefined) chords.push({ at: cursor + (parseFloat(txt(kid(n, 'offset'))) || 0) / div, root, kind: txt(kid(n, 'kind')), bass: pcOf(kid(n, 'bass'), 'bass-step', 'bass-alter') ?? root })
        }
        else if (n.name === 'backup') cursor -= (parseFloat(txt(kid(n, 'duration'))) || 0) / div
        else if (n.name === 'forward' || n.name === 'note') {
          const dur = (parseFloat(txt(kid(n, 'duration'))) || 0) / div
          const v = voice(txt(kid(n, 'voice')) || '1')
          if (n.name === 'note' && kid(n, 'grace')) continue
          const chord = n.name === 'note' && kid(n, 'chord')
          const pitch = kid(n, 'pitch')
          const p = n.name === 'note' && pitch
            ? Math.round((parseInt(txt(kid(pitch, 'octave'))) + 1) * 12 + (STEP[txt(kid(pitch, 'step'))] ?? 0) + (parseFloat(txt(kid(pitch, 'alter'))) || 0)) : 0
          if (chord && v.last) { v.last.p = Math.max(v.last.p, p); continue }
          if (v.end < cursor - EPS) { v.es.push({ p: 0, d: cursor - v.end }); v.last = undefined }
          const tiedStop = p > 0 && kids(n, 'tie').some((t) => t.attrs.type === 'stop')
          const prev = v.es[v.es.length - 1]
          const f = kids(n, 'notations').some((x) => !!kid(x, 'fermata'))
          if (tiedStop && prev && prev.p === p) { prev.d += dur; prev.f ||= f; v.last = prev }
          else { const e: Ent = { p, d: dur, lyric: p > 0 ? lyricOf(n) : undefined, f }; v.es.push(e); v.last = e }
          v.end = cursor + dur
          cursor += dur
        }
        max = Math.max(max, cursor)
      }
      cursor = max
    }
    const pid = part.attrs.id ?? ''
    for (const [vid, v] of voices) {
      if (!v.es.some((e) => e.p > 0)) continue
      let t = 0
      const fermatas = v.es.flatMap((e) => { t += e.d; return e.f && e.p > 0 ? [t] : [] })
      lines.push({ id: `${pid}/${vid}`, name: names.get(pid) || pid, notes: v.es.map((e) => [e.p, e.d]), lyrics: joinLyrics(v.es), ...(fermatas.length ? { fermatas } : {}), ...(chords.length ? { chords } : {}) })
    }
  }
  const cr = kids(find(root, 'identification') ?? root, 'creator').find((c) => c.attrs.type === 'composer')
  return { title: txt(find(root, 'work-title')) || txt(find(root, 'movement-title')), composer: txt(cr), bpm, lines }
}
