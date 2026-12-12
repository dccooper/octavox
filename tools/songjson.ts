// Offline format: an LLM-writable .song.json -> Song (+ lyrics text), validated.
import type { Song, Track } from '../src/types.js';
import { PHONEMES } from '../src/phonemes.js';

export interface SongJson { title: string; lang: string; bpm: number; parts: Partial<Record<'S'|'A'|'T'|'B', { notes: [number, number][]; lyrics?: string }>>; phonemes?: Record<string, string> }

const ORDER = ['S', 'A', 'T', 'B'] as const;
const NAMES = { S: 'Soprano', A: 'Alto', T: 'Tenor', B: 'Bass' } as const;

const clean = (s: string) => s.replace(/^﻿/, '').normalize('NFC').split(/\s+/).filter(Boolean).join(' ');
// ponytail: syllables = tokens split on whitespace and '-'; '_' is one (a hold)
// mirrors applyLyrics in phonemize.ts: punctuation-only tokens count 0, "_" counts 1
const syllables = (lyrics: string) => clean(lyrics).split(/\s+/).reduce((n, tok) => n + tok.replace(/[\u2018\u2019\u02BC]/g, "'").split("-").map((p) => (p === "_" ? p : p.replace(/[^\p{L}\p{N}']/gu, ""))).filter(Boolean).length, 0);

// override keys: lowercase, NFC, curly apostrophes -> "'" (same rule for map keys and looked-up words)
const wordKey = (w: string) => w.normalize('NFC').toLowerCase().replace(/[\u2018\u2019\u02BC]/g, "'");
const codesOf = (v: string) => v.split(/\s+/).filter(Boolean);

export function parseSongJson(text: string): SongJson {
  let j: any;
  try { j = JSON.parse(text.replace(/^﻿/, '')); } catch { throw new Error('song file content is not JSON'); }
  if (!j || typeof j !== 'object' || Array.isArray(j)) throw new Error('song must be a JSON object');
  if (typeof j.title !== 'string' || !j.title.trim()) throw new Error('title must be a non-empty string');
  if (typeof j.lang !== 'string' || !j.lang.trim()) throw new Error('lang must be a non-empty string');
  if (typeof j.bpm !== 'number' || !(j.bpm > 0) || !isFinite(j.bpm)) throw new Error('bpm must be a positive number');
  if (!j.parts || typeof j.parts !== 'object') throw new Error('parts must be an object');
  for (const k of Object.keys(j.parts)) if (!(ORDER as readonly string[]).includes(k)) throw new Error(`unknown part ${k} (use S, A, T, B)`);
  if (!j.parts.S) throw new Error('S part is required');
  for (const k of ORDER) {
    const p = j.parts[k];
    if (!p) continue;
    if (!Array.isArray(p.notes) || !p.notes.length) throw new Error(`${k} notes must be a non-empty array`);
    let sounding = 0;
    p.notes.forEach((n: any, i: number) => {
      if (!Array.isArray(n) || n.length !== 2) throw new Error(`${k} note ${i + 1}: expected [pitch, beats]`);
      const [pitch, beats] = n;
      if (!Number.isInteger(pitch) || pitch < 0 || pitch > 127) throw new Error(`${k} note ${i + 1}: pitch ${pitch} (use 0 for a rest, else 1-127)`);
      if (typeof beats !== 'number' || !(beats > 0) || !isFinite(beats)) throw new Error(`${k} note ${i + 1}: beats ${beats} must be above 0`);
      if (pitch > 0) sounding++;
    });
    if (p.lyrics !== undefined) {
      if (typeof p.lyrics !== 'string') throw new Error(`${k} lyrics must be a string`);
      if (clean(p.lyrics)) {
        const syl = syllables(p.lyrics);
        if (syl !== sounding) throw new Error(`${k} lyrics: ${syl} syllables for ${sounding} notes`);
      }
    }
  }
  if (j.phonemes !== undefined) {
    if (!j.phonemes || typeof j.phonemes !== 'object' || Array.isArray(j.phonemes)) throw new Error('phonemes must be an object of word -> codes');
    for (const [w, v] of Object.entries(j.phonemes)) {
      if (typeof v !== 'string' || !codesOf(v).length) throw new Error(`phonemes["${w}"]: expected space-separated codes`);
      for (const c of codesOf(v)) if (!Object.hasOwn(PHONEMES, c)) throw new Error(`phonemes["${w}"]: unknown code ${c}`);
    }
  }
  return j as SongJson;
}

export function overrideFn(sj: SongJson, base: (w: string, n: number) => string[]): (w: string, n: number) => string[] {
  const map = new Map(Object.entries(sj.phonemes ?? {}).map(([w, v]) => [wordKey(w), codesOf(v)]));
  return (w, n) => map.get(wordKey(w))?.slice() ?? base(w, n);
}

export function songJsonToSong(s: SongJson): Song {
  const spb = 60 / s.bpm;
  const tracks: Track[] = [];
  let duration = 0;
  const last = ORDER.reduce((a, k, i) => (s.parts[k] ? i : a), 0);
  for (const k of ORDER.slice(0, last + 1)) {
    const p = s.parts[k];
    // a missing middle part keeps an empty track so track index == part index (applyLyrics relies on it)
    if (!p) { tracks.push({ name: NAMES[k], notes: [] }); continue; }
    let t = 0;
    const notes: Track['notes'] = [];
    for (const [pitch, beats] of p.notes) {
      const dur = beats * spb;
      if (pitch > 0) notes.push({ pitch, start: t, dur, phonemes: [] });
      t += dur;
    }
    duration = Math.max(duration, t);
    tracks.push({ name: NAMES[k], notes });
  }
  return { duration, tracks };
}

export function songJsonLyrics(s: SongJson): string {
  let out = `# ${s.title.replace(/\s+/g, ' ').trim()}\n`;
  for (const k of ORDER) {
    const l = s.parts[k]?.lyrics;
    if (l && clean(l)) out += `${k}: ${clean(l)}\n`;
  }
  return out;
}
