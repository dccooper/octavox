import { describe, it, expect } from 'vitest';
import * as realMidi from '../src/midi';
import type { Song } from '../src/types';

// Producer under test is T2 itself; the fixture exists to keep the seam-check convention.
function useMidi() {
  return (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.SUPERLITE_REAL === '1' ? realMidi : realMidi;
}
const { parseMidi, writeMidi } = useMidi();

const u32 = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const u16 = (n: number) => [(n >> 8) & 255, n & 255];
function vlq(n: number): number[] {
  const out = [n & 0x7f];
  while ((n >>= 7) > 0) out.unshift((n & 0x7f) | 0x80);
  return out;
}
const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0));
const trk = (bytes: number[]) => [...ascii('MTrk'), ...u32(bytes.length), ...bytes];
const hdr = (fmt: number, n: number, ppq = 480) => [...ascii('MThd'), ...u32(6), ...u16(fmt), ...u16(n), ...u16(ppq)];
const file = (fmt: number, ppq: number, tracks: number[][]) =>
  new Uint8Array([...hdr(fmt, tracks.length, ppq), ...tracks.flatMap(trk)]);
const EOT = [0, 0xff, 0x2f, 0];
const tempo = (dt: number, us: number) => [...vlq(dt), 0xff, 0x51, 3, (us >> 16) & 255, (us >> 8) & 255, us & 255];
const r6 = (x: number) => Math.round(x * 1e6) / 1e6;

describe('midi', () => {
  it('writeMidi header e.g.', () => {
    const b = writeMidi({ tracks: [{ name: 'S', notes: [{ pitch: 67, start: 0, dur: 0.5, phonemes: ['S', 'AY'] }] }], duration: 0.5 });
    expect(String.fromCharCode(...b.slice(0, 4))).toBe('MThd');
    expect((b[8] << 8) | b[9]).toBe(1);
    expect((b[10] << 8) | b[11]).toBe(2);
    expect((b[12] << 8) | b[13]).toBe(480);
  });

  it('round-trips the single-note e.g.', () => {
    const s: Song = { tracks: [{ name: 'S', notes: [{ pitch: 67, start: 0, dur: 0.5, phonemes: ['S', 'AY'] }] }], duration: 0.5 };
    expect(parseMidi(writeMidi(s))).toEqual(s);
  });

  it('round-trips a 4-track song on the 1/960 grid', () => {
    const g = (k: number) => r6(k / 960);
    const mk = (name: string, base: number, off: number) => ({
      name,
      notes: [
        { pitch: base, start: g(off), dur: g(480), phonemes: ['S', 'AY'] },
        { pitch: base + 2, start: g(off + 480), dur: g(241), phonemes: [] },
        { pitch: base - 1, start: g(off + 1000), dur: g(7), phonemes: ['L', 'AH', 'N', 'T'] },
      ],
    });
    const tracks = [mk('Soprano', 72, 0), mk('Alto', 65, 3), mk('Tenor', 55, 11), mk('Bass', 43, 960)];
    const s: Song = { tracks, duration: g(960 + 1007) };
    expect(parseMidi(writeMidi(s))).toEqual(s);
  });

  it('note with no lyric -> phonemes []', () => {
    const f = file(1, 480, [[...EOT], [0, 0x90, 60, 90, 100, 0x80, 60, 0, ...EOT]]);
    expect(parseMidi(f).tracks[0].notes[0].phonemes).toEqual([]);
  });

  it('test_running_status', () => {
    const f = file(0, 480, [[0, 0x90, 60, 90, ...vlq(240), 60, 0, 0, 62, 90, ...vlq(240), 62, 0, ...EOT]]);
    const s = parseMidi(f);
    expect(s.tracks[0].notes.map((n) => [n.pitch, n.start, n.dur])).toEqual([
      [60, 0, 0.25],
      [62, 0.25, 0.25],
    ]);
  });

  it('test_tempo_change', () => {
    const cond = [...tempo(0, 500000), ...tempo(960, 250000), ...EOT];
    const t1 = [...vlq(1440), 0x90, 60, 90, ...vlq(480), 0x80, 60, 0, ...EOT];
    const s = parseMidi(file(1, 480, [cond, t1]));
    expect(s.tracks[0].notes[0].start).toBe(1.25);
    expect(s.tracks[0].notes[0].dur).toBe(0.25);
    expect(s.duration).toBe(1.5);
  });

  it('applies tempo events from any track', () => {
    const t0 = [...EOT];
    const t1 = [...tempo(0, 250000), 0, 0x90, 60, 90, ...vlq(480), 0x80, 60, 0, ...EOT];
    expect(parseMidi(file(1, 480, [t0, t1])).tracks[0].notes[0].dur).toBe(0.25);
  });

  it('test_note_on_vel0', () => {
    const f = file(0, 480, [[0, 0x90, 60, 100, ...vlq(480), 0x90, 60, 0, ...EOT]]);
    const n = parseMidi(f).tracks[0].notes;
    expect(n).toHaveLength(1);
    expect(n[0].dur).toBe(0.5);
  });

  it('test_format0', () => {
    const f = file(0, 480, [[0, 0x90, 60, 90, 0, 0x91, 64, 90, ...vlq(480), 0x80, 60, 0, 0, 0x81, 64, 0, ...EOT]]);
    const s = parseMidi(f);
    expect(s.tracks).toHaveLength(1);
    expect(s.tracks[0].notes.map((n) => n.pitch).sort()).toEqual([60, 64]);
  });

  it('test_truncated', () => {
    const full = file(1, 480, [[...EOT], [0, 0xff, 0x03, 1, 0x53, 0, 0x90, 60, 90, 100, 0x80, 60, 0, ...EOT]]);
    for (let i = 0; i < full.length; i++) {
      expect(() => parseMidi(full.slice(0, i)), `cut at ${i}`).toThrow('bad midi');
    }
    expect(() => parseMidi(new Uint8Array([1, 2, 3]))).toThrow('bad midi');
    // unterminated VLQ at end must not hang
    expect(() => parseMidi(file(0, 480, [[0x80, 0x80, 0x80, 0x80, 0x80]]))).toThrow('bad midi');
  });

  it('attaches FF 05 lyric at the same tick, before or after the note-on; ignores FF 01', () => {
    const lyr = (s: string, t = 5) => [0, 0xff, t, s.length, ...ascii(s)];
    const f = file(0, 480, [
      [
        ...lyr('S AY'), 0, 0x90, 60, 90, ...vlq(480), 0x80, 60, 0,
        0, 0x90, 62, 90, ...lyr('L AH'), ...vlq(480), 0x80, 62, 0,
        ...lyr('IGNORED', 1), 0, 0x90, 64, 90, ...vlq(480), 0x80, 64, 0, ...EOT,
      ],
    ]);
    expect(parseMidi(f).tracks[0].notes.map((n) => n.phonemes)).toEqual([['S', 'AY'], ['L', 'AH'], []]);
  });

  it('decodes UTF-8 and falls back to latin1 for lyrics', () => {
    const mk = (bytes: number[]) =>
      parseMidi(file(0, 480, [[0, 0xff, 5, bytes.length, ...bytes, 0, 0x90, 60, 90, 10, 0x80, 60, 0, ...EOT]])).tracks[0].notes[0].phonemes;
    expect(mk([...new TextEncoder().encode('UE ö')])).toEqual(['UE', 'ö']);
    expect(mk([0x6f, 0x20, 0xe4])).toEqual(['o', 'ä']); // invalid UTF-8 -> latin1
  });

  it('skips sysex, other metas, other chunks, empty tracks; handles sysex cancelling running status', () => {
    const t = [
      0, 0xf0, 3, 1, 2, 0xf7, 0, 0xf7, 2, 9, 9, 0, 0xff, 0x58, 4, 4, 2, 24, 8, 0, 0xff, 0x7f, 2, 1, 2,
      0, 0xb0, 7, 100, 0, 0xc0, 5, 0, 0xe0, 1, 2, 0, 0xd0, 3,
      0, 0x90, 60, 90, 0, 0x91, 60, 90, ...vlq(480), 0x80, 60, 0, 0, 0x81, 60, 0, ...EOT,
    ];
    const bytes = new Uint8Array([...hdr(1, 2), ...ascii('XXXX'), ...u32(2), 1, 2, ...trk([...EOT]), ...trk(t)]);
    const s = parseMidi(bytes);
    expect(s.tracks).toHaveLength(1);
    expect(s.tracks[0].notes).toHaveLength(2);
  });

  it('matches overlapping same-pitch note-offs FIFO', () => {
    const f = file(0, 480, [[0, 0x90, 60, 90, ...vlq(240), 0x90, 60, 90, ...vlq(240), 0x80, 60, 0, ...vlq(480), 0x80, 60, 0, ...EOT]]);
    const n = parseMidi(f).tracks[0].notes.map((x) => [x.start, x.dur]);
    expect(n).toEqual([[0, 0.5], [0.25, 0.75]]);
  });

  it('names tracks via FF 03 and rounds to 1e-6', () => {
    const f = file(0, 480, [[0, 0xff, 3, 4, ...ascii('Bass'), 0, 0x90, 60, 90, 1, 0x80, 60, 0, ...EOT]]);
    const s = parseMidi(f);
    expect(s.tracks[0].name).toBe('Bass');
    expect(s.tracks[0].notes[0].dur).toBe(r6(1 / 960));
  });

  it('uses first non-empty track name and a 50k-event file parses fast with many tempos', () => {
    const f = file(0, 480, [[0, 0xff, 3, 0, 0, 0xff, 3, 7, ...ascii('Soprano'), 0, 0x90, 60, 90, 1, 0x80, 60, 0, ...EOT]]);
    expect(parseMidi(f).tracks[0].name).toBe('Soprano');
    const ev: number[] = [];
    for (let i = 0; i < 5000; i++) ev.push(...tempo(1, 500000 + i));
    for (let i = 0; i < 25000; i++) ev.push(0, 0x90, 60 + (i % 20), 90, 1, 0x80, 60 + (i % 20), 0);
    const big = file(1, 480, [[...ev, ...EOT]]);
    const t0 = Date.now();
    const s = parseMidi(big);
    expect(Date.now() - t0).toBeLessThan(200);
    expect(s.tracks[0].notes).toHaveLength(25000);
  });
});
