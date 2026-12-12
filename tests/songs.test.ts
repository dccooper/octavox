import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import { parseMidi } from '../src/midi';
import { PHONEMES } from '../src/phonemes';
import { allocate, DOLLS } from '../src/choir';
import { renderVoice } from '../src/synth';
import { MASTER_GAIN } from '../src/player';

const SONGS = readdirSync('songs').filter((f) => f.endsWith('.mid')).map((f) => f.slice(0, -4));
const SOURCES = readFileSync('songs/SOURCES.md', 'utf8');
const INDEX = readFileSync('index.html', 'utf8');

it('library has at least 20 songs', () => expect(SONGS.length).toBeGreaterThanOrEqual(20));
const load = (n: string) => parseMidi(new Uint8Array(readFileSync(`songs/${n}.mid`)));

describe.each(SONGS)('%s', (name) => {
  const song = load(name);
  it('test_four_parts', () => {
    expect(song.tracks.length).toBe(4);
    expect(song.tracks.map((t) => t.name)).toEqual(['Soprano', 'Alto', 'Tenor', 'Bass']);
    for (const t of song.tracks) expect(t.notes.length).toBeGreaterThan(0);
  });
  it('test_lyrics_coverage (every part)', () => {
    for (const t of song.tracks) expect(t.notes.filter((n) => n.phonemes.length > 0).length / t.notes.length, t.name).toBeGreaterThanOrEqual(0.9);
  });
  // parts without their own lyric line follow the soprano's words, which only works when they move together
  const ownWords = (p: string) => existsSync(`songs/${name}.lyrics.txt`) && new RegExp(`^${p}:`, 'm').test(readFileSync(`songs/${name}.lyrics.txt`, 'utf8'));
  if (!['A', 'T', 'B'].every(ownWords)) it('homophonic: each part re-articulates >= 75% of soprano starts, >= 70% of its starts are soprano starts', () => {
    const key = (x: number) => Math.round(x * 1000);
    const sop = new Set(song.tracks[0].notes.map((n) => key(n.start)));
    for (const t of song.tracks.slice(1)) {
      const on = new Set(t.notes.map((n) => key(n.start)));
      expect([...sop].filter((x) => on.has(x)).length / sop.size, t.name).toBeGreaterThanOrEqual(0.75);
      expect(t.notes.filter((n) => sop.has(key(n.start))).length / t.notes.length, t.name).toBeGreaterThanOrEqual(0.7);
    }
  });
  it('listed in SOURCES.md and index.html', () => {
    expect(SOURCES).toContain(`${name}.mid`);
    expect(INDEX).toContain(`value="${name}.mid"`);
  });
  it('test_known_codes', () => {
    for (const t of song.tracks) for (const n of t.notes) for (const p of n.phonemes) expect(PHONEMES[p], p).toBeDefined();
  });
  it('test_ranges', () => {
    const s = song.tracks[0].notes;
    expect(s.filter((n) => n.pitch >= 60 && n.pitch <= 81).length / s.length).toBeGreaterThanOrEqual(0.9);
  });
});

describe('master mix headroom', () => {
  // renders each voice exactly as ui.ts does (lofi on by default, song.duration, voice index, formantScale)
  it.each(['immortal-invisible', 'amazing-grace', 'adeste-fideles'])('%s: 8 voices x MASTER_GAIN never exceed 1.0', (name) => {
    const song = load(name);
    const parts = allocate(song);
    const bufs = DOLLS.map((d, i) => renderVoice(parts[d.name] ?? [], { sampleRate: 22050, duration: song.duration, lofi: true, formantScale: d.formantScale, voice: i }));
    const n = Math.max(...bufs.map((b) => b.length));
    let peak = 0;
    for (let k = 0; k < n; k++) {
      let s = 0;
      for (const b of bufs) s += b[k] ?? 0;
      peak = Math.max(peak, Math.abs(s * MASTER_GAIN));
    }
    expect(peak).toBeLessThanOrEqual(1.0);
  }, 60_000);
});

// Bach chorales: lower parts with their own lyric line sing the soprano's whole text (only holds/melisma differ)
describe('Bach chorales keep every word in every part', () => {
  const group = /<optgroup label="Bach chorales">([\s\S]*?)<\/optgroup>/.exec(INDEX)?.[1] ?? '';
  const names = [...group.matchAll(/value="([^"]+)\.mid"/g)].map((m) => m[1]);
  it('has 12 chorales', () => expect(names).toHaveLength(12));
  const text = (line: string) => line.replace(/^[SATB]:/, '').replace(/[-_\s]/g, '').replace(/[^\p{L}]/gu, '');
  it.each(names)('%s', (name) => {
    const lines = readFileSync(`songs/${name}.lyrics.txt`, 'utf8').split('\n').filter((l) => /^[SATB]:/.test(l));
    for (const l of lines.slice(1)) expect(text(l), l.slice(0, 2)).toBe(text(lines[0]));
  });
});
