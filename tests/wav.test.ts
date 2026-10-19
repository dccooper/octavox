import { describe, expect, it } from 'vitest';
import { encodeWav, mixdown } from '../src/wav';

function ascii(bytes: Uint8Array, start: number, len: number): string {
  return String.fromCharCode(...bytes.subarray(start, start + len));
}

describe('mixdown', () => {
  it('sums gained buffers, missing samples count as 0, output length is longest buffer', () => {
    const out = mixdown([new Float32Array([0.5, 0.5]), new Float32Array([0.25])], [1, 0]);
    expect(out).toEqual(new Float32Array([0.5, 0.5]));
  });

  it('scales the whole output so the peak is exactly 0.99 when peak exceeds 0.99', () => {
    const out = mixdown([new Float32Array([0.8]), new Float32Array([0.8])], [1, 1]);
    expect(out[0]).toBeCloseTo(0.99);
  });
});

describe('encodeWav', () => {
  it('produces 44-byte header plus 2 bytes per sample', () => {
    expect(encodeWav(new Float32Array(10), 22050).length).toBe(64);
  });

  it('test_header: writes a valid 16-bit mono PCM RIFF header', () => {
    const n = 10;
    const bytes = encodeWav(new Float32Array(n), 22050);
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    expect(ascii(bytes, 0, 4)).toBe('RIFF');
    expect(ascii(bytes, 8, 4)).toBe('WAVE');
    expect(ascii(bytes, 12, 4)).toBe('fmt ');
    expect(view.getUint16(20, true)).toBe(1);
    expect(view.getUint16(22, true)).toBe(1);
    expect(view.getUint32(24, true)).toBe(22050);
    expect(view.getUint16(34, true)).toBe(16);
    expect(ascii(bytes, 36, 4)).toBe('data');
    expect(view.getUint32(40, true)).toBe(2 * n);
  });

  it('test_clip: clamps to [-1,1] and scales asymmetrically to int16', () => {
    const bytes = encodeWav(new Float32Array([1.5, -1.5]), 22050);
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    expect(view.getInt16(44, true)).toBe(32767);
    expect(view.getInt16(46, true)).toBe(-32768);
  });

  it('encodes NaN as 0 and mixdown ignores NaN samples and missing gains', () => {
    const bytes = encodeWav(new Float32Array([NaN, 0.5]), 22050);
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    expect(bytes.length).toBe(48);
    expect(view.getInt16(44, true)).toBe(0);
    const m = mixdown([new Float32Array([NaN, 0.5]), new Float32Array([0.25, 0.25])], [1]);
    expect(Array.from(m)).toEqual([0, 0.5]);
  });
});
