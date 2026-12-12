import { describe, it, expect } from 'vitest'
import { deflateRawSync } from 'node:zlib'
import { readMusicXml } from '../tools/musicxml'

const enc = (s: string) => new TextEncoder().encode(s)
const note = (step: string, oct: number, dur: number, extra = '', alter = 0) =>
  `<note><pitch><step>${step}</step>${alter ? `<alter>${alter}</alter>` : ''}<octave>${oct}</octave></pitch><duration>${dur}</duration>${extra}</note>`
const lyric = (syl: string, text: string) => `<lyric number="1"><syllabic>${syl}</syllabic><text>${text}</text></lyric>`
const rest = (dur: number, extra = '') => `<note><rest/><duration>${dur}</duration>${extra}</note>`
const score = (body: string, head = '') =>
  `<?xml version="1.0" encoding="UTF-8"?>\r\n<score-partwise version="3.1">${head}<part-list><score-part id="P1"><part-name>Soprano</part-name></score-part></part-list>${body}</score-partwise>`
const part = (measures: string, id = 'P1') => `<part id="${id}">${measures}</part>`
const measure = (n: number, inner: string, div = 1) =>
  `<measure number="${n}"><attributes><divisions>${div}</divisions></attributes>${inner}</measure>`

const silent = score(part(measure(1,
  note('C', 5, 1, '<type>quarter</type>' + lyric('begin', 'Si')) +
  note('D', 5, 1, lyric('end', 'lent')) + rest(1) +
  note('E', 5, 2, lyric('single', 'night')))))

describe('readMusicXml', () => {
  it('example', () => {
    expect(readMusicXml(enc(silent))).toEqual({
      title: '', composer: '', bpm: 100,
      lines: [{ id: 'P1/1', name: 'Soprano', notes: [[72, 1], [74, 1], [0, 1], [76, 2]], lyrics: 'Si-lent night' }],
    })
  })

  it('alter and tie and trailing hold', () => {
    const x = score(part(measure(1,
      note('F', 4, 1, '', 1) +
      note('G', 4, 1, '<tie type="start"/>' + lyric('single', 'a')) + note('G', 4, 1, '<tie type="stop"/>') +
      note('A', 4, 1))))
    const l = readMusicXml(enc(x)).lines[0]
    expect(l.notes).toEqual([[66, 1], [67, 2], [69, 1]])
    expect(l.lyrics).toBe('_ a _')
  })

  it('test_two_voices', () => {
    const x = score(part(measure(1,
      note('C', 5, 2, '<voice>1</voice>') + `<backup><duration>2</duration></backup>` + note('E', 4, 1, '<voice>2</voice>') + note('F', 4, 1, '<voice>2</voice>'))))
    const r = readMusicXml(enc(x))
    expect(r.lines.map((l) => l.id)).toEqual(['P1/1', 'P1/2'])
    expect(r.lines[0].notes).toEqual([[72, 2]])
    expect(r.lines[1].notes).toEqual([[64, 1], [65, 1]])
  })

  it('test_chord_top', () => {
    const x = score(part(measure(1, note('C', 4, 1) + note('G', 4, 1, '<chord/>') + note('E', 4, 1, '<chord/>'))))
    expect(readMusicXml(enc(x)).lines[0].notes).toEqual([[67, 1]])
  })

  it('test_mxl', () => {
    const name = enc('score.xml'), data = enc(silent), comp = deflateRawSync(data)
    const cname = enc('META-INF/container.xml')
    const cdata = enc('<container><rootfiles><rootfile full-path="score.xml"/></rootfiles></container>')
    const files = [{ n: cname, raw: cdata, c: cdata, m: 0 }, { n: name, raw: data, c: comp, m: 8 }]
    const parts: Buffer[] = [], cen: Buffer[] = []
    let off = 0
    for (const f of files) {
      const h = Buffer.alloc(30)
      h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(f.m, 8)
      h.writeUInt32LE(f.c.length, 18); h.writeUInt32LE(f.raw.length, 22); h.writeUInt16LE(f.n.length, 26)
      const c = Buffer.alloc(46)
      c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(f.m, 10)
      c.writeUInt32LE(f.c.length, 20); c.writeUInt32LE(f.raw.length, 24); c.writeUInt16LE(f.n.length, 28); c.writeUInt32LE(off, 42)
      cen.push(Buffer.concat([c, f.n]))
      const rec = Buffer.concat([h, f.n, f.c]); parts.push(rec); off += rec.length
    }
    const cd = Buffer.concat(cen)
    const e = Buffer.alloc(22)
    e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(2, 8); e.writeUInt16LE(2, 10); e.writeUInt32LE(cd.length, 12); e.writeUInt32LE(off, 16)
    const zip = new Uint8Array(Buffer.concat([...parts, cd, e]))
    expect(readMusicXml(zip)).toEqual(readMusicXml(enc(silent)))
  })

  it('test_tempo', () => {
    const x = score(part(measure(1, '<direction><sound tempo="72"/></direction>' + note('C', 4, 1) + '<sound tempo="90"/>')))
    expect(readMusicXml(enc(x)).bpm).toBe(72)
  })

  it('test_title', () => {
    expect(readMusicXml(enc(score(part(measure(1, note('C', 4, 1))), '<work><work-title>W</work-title></work><movement-title>M</movement-title>'))).title).toBe('W')
    const r = readMusicXml(enc(score(part(measure(1, note('C', 4, 1))), '<movement-title>M</movement-title><identification><creator type="composer">Bach</creator></identification>')))
    expect(r.title).toBe('M')
    expect(r.composer).toBe('Bach')
  })

  it('test_entities', () => {
    const x = score(part(measure(1, note('C', 4, 1, lyric('single', 'a&amp;b')) + note('D', 4, 1, lyric('single', 'k&#228;se')))))
    expect(readMusicXml(enc(x)).lines[0].lyrics).toBe('a&b käse')
  })

  it('test_no_lyrics', () => {
    expect(readMusicXml(enc(score(part(measure(1, note('C', 4, 1)))))).lines[0].lyrics).toBe('')
  })

  it('test_bad', () => {
    expect(() => readMusicXml(enc('hello world'))).toThrow('not a MusicXML score')
    expect(() => readMusicXml(enc('<score-timewise></score-timewise>'))).toThrow('not a MusicXML score')
  })

  it('test_triplet', () => {
    const x = score(part(measure(1, [1, 2, 3].map((i) => note('C', 4, 1, lyric('single', 'x' + i))).join('')).replace('<divisions>1', '<divisions>3')))
    const l = readMusicXml(enc(x)).lines[0]
    expect(l.notes.length).toBe(3)
    expect(Math.abs(l.notes.reduce((s, n) => s + n[1], 0) - 1)).toBeLessThan(1e-9)
  })

  it('dotted duration', () => {
    const x = score(part(measure(1, note('C', 4, 3) + note('D', 4, 1), 2)))
    expect(readMusicXml(enc(x)).lines[0].notes).toEqual([[60, 1.5], [62, 0.5]])
  })

  it('divisions change mid-piece', () => {
    const x = score(part(measure(1, note('C', 4, 1), 1) + measure(2, note('D', 4, 4), 4)))
    expect(readMusicXml(enc(x)).lines[0].notes).toEqual([[60, 1], [62, 1]])
  })

  it('empty parts and grace, forward', () => {
    const x = score(part(measure(1, '')) + part(measure(1,
      note('C', 4, 1) + '<note><grace/><pitch><step>D</step><octave>4</octave></pitch></note>' + '<forward><duration>1</duration></forward>' + note('E', 4, 1)), 'P2'))
    const r = readMusicXml(enc(x))
    expect(r.lines.map((l) => l.id)).toEqual(['P2/1'])
    expect(r.lines[0].notes).toEqual([[60, 1], [0, 1], [64, 1]])
  })

  it('non-ASCII and CRLF', () => {
    const x = score(part(measure(1, note('C', 4, 1, lyric('single', 'Frère')) + note('D', 4, 1, lyric('single', 'Åre')))))
    expect(readMusicXml(enc(x.replace(/\n/g, '\r\n'))).lines[0].lyrics).toBe('Frère Åre')
  })
})

describe('fermatas', () => {
  it('each line lists the beat where every fermata note ends (ties extend it)', () => {
    const f = '<notations><fermata type="upright"/></notations>'
    const x = score(part(measure(1, note('C', 5, 1) + note('D', 5, 1, f) + note('E', 5, 1, '<tie type="start"/>' + f)) +
      measure(2, note('E', 5, 1, '<tie type="stop"/>') + note('F', 5, 2))))
    expect(readMusicXml(enc(x)).lines[0].fermatas).toEqual([2, 4])
  })
  it('no fermatas: field left out', () => expect(readMusicXml(enc(silent)).lines[0]).not.toHaveProperty('fermatas'))
})

describe('chord symbols', () => {
  const h = (step: string, kind: string, alter = 0, bass = '') =>
    `<harmony><root><root-step>${step}</root-step>${alter ? `<root-alter>${alter}</root-alter>` : ''}</root><kind text="x">${kind}</kind>${bass}</harmony>`
  it('each line lists its harmony symbols with beat, root and bass pitch class, kind', () => {
    const x = score(part(measure(1, h('B', 'major', -1) + note('C', 5, 2) + h('D', 'dominant', 0, '<bass><bass-step>F</bass-step><bass-alter>1</bass-alter></bass>') + note('D', 5, 2)) +
      measure(2, rest(1) + h('G', 'minor') + note('G', 4, 3))))
    expect(readMusicXml(enc(x)).lines[0].chords).toEqual([
      { at: 0, root: 10, kind: 'major', bass: 10 }, { at: 2, root: 2, kind: 'dominant', bass: 6 }, { at: 5, root: 7, kind: 'minor', bass: 7 }])
  })
  it('no harmony: field left out', () => expect(readMusicXml(enc(silent)).lines[0]).not.toHaveProperty('chords'))
})
