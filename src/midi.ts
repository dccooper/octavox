import type { Note, Song, Track } from './types';

const PPQ = 480;
const TICKS_PER_SEC = 960; // at the fixed 500000 us/quarter written by writeMidi
const bad = () => new Error('bad midi');
const r6 = (x: number) => Math.round(x * 1e6) / 1e6;

interface RawNote { pitch: number; on: number; off: number; ch: number }
interface RawTrack { name: string; notes: RawNote[]; lyrics: { tick: number; text: string }[] }

function decodeText(b: Uint8Array): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(b);
  } catch {
    let s = '';
    for (const c of b) s += String.fromCharCode(c);
    return s;
  }
}

function parseTrack(d: Uint8Array, start: number, end: number, tempos: { tick: number; us: number }[]): RawTrack {
  const out: RawTrack = { name: '', notes: [], lyrics: [] };
  const open = new Map<number, RawNote[]>(); // key = ch*128+pitch, FIFO
  let p = start;
  let tick = 0;
  let running = 0;
  let named = false;
  const byte = () => {
    if (p >= end) throw bad();
    return d[p++];
  };
  const vlq = () => {
    let v = 0;
    for (let i = 0; i < 4; i++) {
      const b = byte();
      v = v * 128 + (b & 0x7f);
      if (!(b & 0x80)) return v;
    }
    throw bad();
  };
  const closeNote = (ch: number, pitch: number) => {
    const q = open.get(ch * 128 + pitch);
    const n = q?.shift();
    if (n) n.off = tick;
  };
  while (p < end) {
    tick += vlq();
    let status = byte();
    if (status === 0xff) {
      running = 0;
      const type = byte();
      const len = vlq();
      if (p + len > end) throw bad();
      const body = d.subarray(p, p + len);
      p += len;
      if (type === 0x2f) break;
      if (type === 0x51 && len === 3) tempos.push({ tick, us: (body[0] << 16) | (body[1] << 8) | body[2] });
      else if (type === 0x03 && !named) { out.name = decodeText(body); named = out.name.trim() !== ''; }
      else if (type === 0x05) out.lyrics.push({ tick, text: decodeText(body) });
      continue;
    }
    if (status === 0xf0 || status === 0xf7) {
      running = 0;
      const len = vlq();
      if (p + len > end) throw bad();
      p += len;
      continue;
    }
    let first: number;
    if (status & 0x80) {
      running = status;
      first = byte();
    } else {
      if (!running) throw bad();
      first = status;
      status = running;
    }
    const kind = status & 0xf0;
    const ch = status & 0x0f;
    if (kind === 0xc0 || kind === 0xd0) continue;
    if (kind === 0xf0) throw bad();
    const second = byte();
    if (first & 0x80 || second & 0x80) throw bad();
    if (kind === 0x90 && second > 0) {
      const n: RawNote = { pitch: first, on: tick, off: -1, ch };
      out.notes.push(n);
      const k = ch * 128 + first;
      const q = open.get(k);
      if (q) q.push(n); else open.set(k, [n]);
    } else if (kind === 0x80 || kind === 0x90) {
      closeNote(ch, first);
    }
  }
  for (const n of out.notes) if (n.off < 0) n.off = tick; // dangling: close at track end
  return out;
}

export function parseMidi(data: Uint8Array): Song {
  const u32 = (o: number) => (data[o] * 2 ** 24) + (data[o + 1] << 16) + (data[o + 2] << 8) + data[o + 3];
  const tag = (o: number) => String.fromCharCode(data[o], data[o + 1], data[o + 2], data[o + 3]);
  if (data.length < 14 || tag(0) !== 'MThd') throw bad();
  const hlen = u32(4);
  if (hlen < 6 || 8 + hlen > data.length) throw bad();
  const ntracks = (data[10] << 8) | data[11];
  const div = (data[12] << 8) | data[13];
  if (div === 0 || div & 0x8000) throw bad();
  let p = 8 + hlen;
  const tempos: { tick: number; us: number }[] = [];
  const raws: RawTrack[] = [];
  let found = 0;
  while (p < data.length && found < ntracks) {
    if (p + 8 > data.length) throw bad();
    const len = u32(p + 4);
    const bodyStart = p + 8;
    if (bodyStart + len > data.length) throw bad();
    if (tag(p) === 'MTrk') {
      raws.push(parseTrack(data, bodyStart, bodyStart + len, tempos));
      found++;
    }
    p = bodyStart + len;
  }
  if (found < ntracks) throw bad();

  // tempo map: stable sort by tick, later event at same tick wins
  const map = tempos.map((t, i) => ({ ...t, i })).sort((a, b) => a.tick - b.tick || a.i - b.i);
  const segs: { tick: number; sec: number; us: number }[] = [{ tick: 0, sec: 0, us: 500000 }];
  for (const t of map) {
    const last = segs[segs.length - 1];
    const sec = last.sec + ((t.tick - last.tick) * last.us) / (div * 1e6);
    if (t.tick === last.tick) last.us = t.us;
    else segs.push({ tick: t.tick, sec, us: t.us });
  }
  const toSec = (tick: number) => {
    let lo = 0;
    let hi = segs.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (segs[mid].tick <= tick) lo = mid; else hi = mid - 1;
    }
    const s = segs[lo];
    return (s.sec + ((tick - s.tick) * s.us) / (div * 1e6));
  };

  const tracks: Track[] = [];
  let duration = 0;
  for (const r of raws) {
    if (!r.notes.length) continue;
    const lyricAt = new Map<number, string>();
    for (const l of r.lyrics) lyricAt.set(l.tick, (lyricAt.get(l.tick) ?? '') + (lyricAt.has(l.tick) ? ' ' : '') + l.text);
    const sorted = [...r.notes].sort((a, b) => a.on - b.on);
    const used = new Set<number>();
    const notes: Note[] = sorted.map((n) => {
      let phonemes: string[] = [];
      if (!used.has(n.on) && lyricAt.has(n.on)) {
        used.add(n.on);
        phonemes = lyricAt.get(n.on)!.trim().split(/\s+/).filter(Boolean);
      }
      const s0 = toSec(n.on);
      const s1 = toSec(n.off);
      duration = Math.max(duration, r6(s1));
      return { pitch: n.pitch, start: r6(s0), dur: r6(s1 - s0), phonemes };
    });
    tracks.push({ name: r.name, notes });
  }
  return { tracks, duration };
}

function vlqBytes(n: number): number[] {
  const out = [n & 0x7f];
  while ((n = Math.floor(n / 128)) > 0) out.unshift((n & 0x7f) | 0x80);
  return out;
}

function chunk(tag: string, body: number[]): number[] {
  const n = body.length;
  return [...[...tag].map((c) => c.charCodeAt(0)), (n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255, ...body];
}

export function writeMidi(song: Song): Uint8Array {
  const enc = new TextEncoder();
  const chunks: number[][] = [];
  chunks.push(chunk('MTrk', [0, 0xff, 0x51, 3, 0x07, 0xa1, 0x20, 0, 0xff, 0x2f, 0]));
  for (const t of song.tracks) {
    const name = [...enc.encode(t.name)];
    const ev: { tick: number; order: number; bytes: number[] }[] = [];
    for (const n of t.notes) {
      const on = Math.round(n.start * TICKS_PER_SEC);
      const off = Math.max(on + 1, Math.round((n.start + n.dur) * TICKS_PER_SEC));
      if (n.phonemes.length) {
        const text = [...enc.encode(n.phonemes.join(' '))];
        ev.push({ tick: on, order: 1, bytes: [0xff, 0x05, ...vlqBytes(text.length), ...text] });
      }
      ev.push({ tick: on, order: 2, bytes: [0x90, n.pitch & 127, 90] });
      ev.push({ tick: off, order: 0, bytes: [0x80, n.pitch & 127, 0] });
    }
    ev.sort((a, b) => a.tick - b.tick || a.order - b.order);
    const body: number[] = [0, 0xff, 0x03, ...vlqBytes(name.length), ...name];
    let prev = 0;
    for (const e of ev) {
      body.push(...vlqBytes(e.tick - prev), ...e.bytes);
      prev = e.tick;
    }
    body.push(0, 0xff, 0x2f, 0);
    chunks.push(chunk('MTrk', body));
  }
  const n = chunks.length;
  const header = chunk('MThd', [0, 1, (n >> 8) & 255, n & 255, (PPQ >> 8) & 255, PPQ & 255]);
  return new Uint8Array([...header, ...chunks.flat()]);
}
