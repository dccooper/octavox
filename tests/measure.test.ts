import { describe, it, expect } from 'vitest';
import { readWav, bandLevels, bandError, renderMix, BAND_CENTRES } from '../tools/measure';
import { encodeWav } from '../src/wav';
import { allocate, DOLLS } from '../src/choir';
import { renderVoice, REVERB_T60 } from '../src/synth';
import { MASTER_GAIN } from '../src/player';
import type { Song } from '../src/types';

const SR = 22050;
const sine = (f: number, n = SR) => Float32Array.from({ length: n }, (_, i) => 0.5 * Math.sin((2 * Math.PI * f * i) / SR));

function chunk(id: string, body: Uint8Array): Uint8Array {
  const out = new Uint8Array(8 + body.length + (body.length & 1));
  out.set(new TextEncoder().encode(id), 0);
  new DataView(out.buffer).setUint32(4, body.length, true);
  out.set(body, 8);
  return out;
}
function wav(chunks: Uint8Array[]): Uint8Array {
  const total = chunks.reduce((a, c) => a + c.length, 4);
  const out = new Uint8Array(8 + total);
  out.set(new TextEncoder().encode('RIFF'), 0);
  new DataView(out.buffer).setUint32(4, total, true);
  out.set(new TextEncoder().encode('WAVE'), 8);
  let o = 12;
  for (const c of chunks) { out.set(c, o); o += c.length; }
  return out;
}
function fmt(tag: number, ch: number, bits: number): Uint8Array {
  const b = new Uint8Array(16);
  const v = new DataView(b.buffer);
  v.setUint16(0, tag, true); v.setUint16(2, ch, true); v.setUint32(4, SR, true);
  v.setUint32(8, SR * ch * bits / 8, true); v.setUint16(12, ch * bits / 8, true); v.setUint16(14, bits, true);
  return b;
}

describe('bandError', () => {
  it('equal', () => expect(bandError([0, -3], [0, -3])).toEqual({ rms: 0, perBand: [0, 0] }));
  it('diff', () => expect(bandError([1, -1], [0, 0])).toEqual({ rms: 1, perBand: [1, -1] }));
});

describe('bandLevels', () => {
  it('test_sine_band', () => {
    const b = bandLevels(sine(1000), SR);
    expect(b.length).toBe(16);
    const top = b.indexOf(Math.max(...b));
    expect(top).toBe(8);
    expect(b[8] - b[0]).toBeGreaterThanOrEqual(15);
    expect(b[8] - b[15]).toBeGreaterThanOrEqual(15);
  });
  it('test_bands_16', () => {
    expect(BAND_CENTRES.length).toBe(16);
    expect(BAND_CENTRES[0]).toBe(160);
    expect(BAND_CENTRES[15]).toBe(5000);
    const noise = Float32Array.from({ length: SR }, () => Math.random() - 0.5);
    const b = bandLevels(noise, SR);
    const sum = b.reduce((a, x) => a + 10 ** (x / 10), 0);
    expect(10 * Math.log10(sum)).toBeCloseTo(0, 3);
  });
  it('test_silence_finite', () => {
    const b = bandLevels(new Float32Array(SR), SR);
    expect(b.every(Number.isFinite)).toBe(true);
    expect(JSON.stringify(b)).not.toMatch(/null|Infinity|NaN/);
    expect(bandLevels(new Float32Array(0), SR).every(Number.isFinite)).toBe(true);
  });
});

describe('readWav', () => {
  it('test_wav_roundtrip', () => {
    const x = sine(440, 1000);
    const r = readWav(encodeWav(x, SR));
    expect(r.sampleRate).toBe(SR);
    expect(r.samples.length).toBe(1000);
    for (let i = 0; i < x.length; i++) expect(Math.abs(r.samples[i] - x[i])).toBeLessThanOrEqual(1 / 32768);
  });
  it('test_wav_stereo_float', () => {
    const d = new Float32Array([0.5, -0.5, 1, 0, 0.25, 0.75]);
    const r = readWav(wav([chunk('fmt ', fmt(3, 2, 32)), chunk('data', new Uint8Array(d.buffer))]));
    expect(Array.from(r.samples)).toEqual([0, 0.5, 0.5]);
  });
  it('test_wav_bad', () => expect(() => readWav(new Uint8Array(64))).toThrow());
  it('extra chunks before data', () => {
    const pcm = new Uint8Array(new Int16Array([16384, -16384]).buffer);
    const r = readWav(wav([chunk('fmt ', fmt(1, 1, 16)), chunk('LIST', new Uint8Array(5)), chunk('data', pcm)]));
    expect(r.samples[0]).toBeCloseTo(0.5, 4);
    expect(r.samples.length).toBe(2);
  });
  it('24-bit throws clearly', () => {
    expect(() => readWav(wav([chunk('fmt ', fmt(1, 1, 24)), chunk('data', new Uint8Array(6))]))).toThrow(/24/);
  });
});

describe('renderMix', () => {
  it('test_mix_matches_ui', () => {
    const song: Song = { duration: 0.5, tracks: [{ name: 'Soprano', notes: [{ pitch: 69, start: 0, dur: 0.5, phonemes: ['AA'] }] }] };
    const mix = renderMix(song, SR);
    const alloc = allocate(song);
    const duration = song.duration + REVERB_T60;
    const exp = new Float32Array(mix.length);
    DOLLS.forEach((d, voice) => {
      const buf = renderVoice(alloc[d.name] ?? [], { sampleRate: SR, duration, lofi: true, formantScale: d.formantScale, voice });
      for (let i = 0; i < buf.length; i++) exp[i] += buf[i] * MASTER_GAIN;
    });
    expect(mix.length).toBe(exp.length);
    let max = 0;
    for (let i = 0; i < mix.length; i++) max = Math.max(max, Math.abs(mix[i] - exp[i]));
    expect(max).toBeLessThan(1e-6);
  });
});
