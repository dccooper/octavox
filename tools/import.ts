// Offline import tool: turns a Mutopia (LilyPond) MIDI into 4 tracks Soprano/Alto/Tenor/Bass.
// Usage: npx tsx tools/import.ts IN.mid [--transpose SEMITONES] > OUT.mid
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { parseMidi, writeMidi } from '../src/midi';
import type { Note, Song, Track } from '../src/types';

const NAMES = ['Soprano', 'Alto', 'Tenor', 'Bass'];
const EPS = 1e-6;
const mean = (t: Track) => t.notes.reduce((s, n) => s + n.pitch, 0) / t.notes.length;

/** Split one staff track holding two voices (LilyPond partcombine) into [upper, lower]. */
function splitVoices(notes: Note[]): [Note[], Note[]] {
  const up: Note[] = [], lo: Note[] = [];
  const free = (v: Note[], t: number) => v.length === 0 || v[v.length - 1].start + v[v.length - 1].dur <= t + EPS;
  const byStart = new Map<number, Note[]>();
  for (const n of [...notes].sort((a, b) => a.start - b.start)) {
    const k = Math.round(n.start * 1e6) / 1e6;
    byStart.set(k, [...(byStart.get(k) ?? []), n]);
  }
  for (const [t, ns] of byStart) {
    ns.sort((a, b) => b.pitch - a.pitch);
    if (ns.length > 1) { up.push(ns[0]); lo.push(ns[ns.length - 1]); continue; }
    const n = ns[0], fu = free(up, t), fl = free(lo, t);
    if (fu === fl) { up.push(n); lo.push({ ...n, phonemes: [...n.phonemes] }); } // unison (or both busy)
    else (fu ? up : lo).push(n);
  }
  return [up, lo];
}

/** One note per start time (the highest): chords inside a single part lose their lyrics in MIDI. */
function topLine(notes: Note[]): Note[] {
  const top = new Map<number, Note>();
  for (const n of notes) {
    const k = Math.round(n.start * 1e6);
    const cur = top.get(k);
    if (!cur || n.pitch > cur.pitch) top.set(k, n);
  }
  return [...top.values()].sort((a, b) => a.start - b.start);
}

export function toSatb(song: Song): Song {
  // full scores (opera, oratorio): keep only the chorus tracks named exactly Soprano/Alto/Tenor/Bass
  const voices = NAMES.map((v) => song.tracks.find((t) => t.name.trim() === v && t.notes.length > 0));
  const tracks = (voices.every(Boolean) ? (voices as Track[]) : song.tracks.filter((t) => t.notes.length > 0))
    .sort((a, b) => mean(b) - mean(a));
  let parts: Note[][];
  if (tracks.length === 4) parts = tracks.map((t) => topLine(t.notes));
  else if (tracks.length === 2) parts = [...splitVoices(tracks[0].notes), ...splitVoices(tracks[1].notes)];
  else throw new Error(`expected 4 one-voice or 2 two-voice tracks, got ${tracks.length}`);
  const lead = Math.min(...parts.flatMap((p) => p.map((x) => x.start))); // e.g. a solo before the chorus
  return {
    duration: song.duration - lead,
    tracks: parts.map((notes, i) => ({ name: NAMES[i], notes: notes.map((x) => ({ ...x, start: x.start - lead })) })),
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const song = toSatb(parseMidi(new Uint8Array(readFileSync(process.argv[2]))));
    const tr = process.argv[3] === '--transpose' ? Number(process.argv[4]) : 0; // e.g. +12 for a men's-choir setting
    for (const t of song.tracks) for (const n of t.notes) n.pitch += tr;
    process.stdout.write(Buffer.from(writeMidi(song)));
  } catch (e) {
    process.stderr.write(`import: ${(e as Error).message}\n`);
    process.exit(1);
  }
}
