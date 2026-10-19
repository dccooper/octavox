export function mixdown(buffers: Float32Array[], gains: number[]): Float32Array {
  let length = 0;
  for (const buf of buffers) length = Math.max(length, buf.length);

  const out = new Float32Array(length);
  for (let k = 0; k < buffers.length; k++) {
    const buf = buffers[k];
    const gain = Number.isFinite(gains[k]) ? gains[k] : 0;
    for (let i = 0; i < buf.length; i++) {
      const v = buf[i];
      if (Number.isFinite(v)) out[i] += gain * v;
    }
  }

  let peak = 0;
  for (let i = 0; i < length; i++) peak = Math.max(peak, Math.abs(out[i]));
  if (peak > 0.99) {
    const scale = 0.99 / peak;
    for (let i = 0; i < length; i++) out[i] *= scale;
  }
  return out;
}

export function encodeWav(samples: Float32Array, sampleRate: number): Uint8Array {
  const dataSize = samples.length * 2;
  const bytes = new Uint8Array(44 + dataSize);
  const view = new DataView(bytes.buffer);
  const writeAscii = (offset: number, text: string): void => {
    for (let i = 0; i < text.length; i++) bytes[offset + i] = text.charCodeAt(i);
  };

  writeAscii(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeAscii(8, 'WAVE');
  writeAscii(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeAscii(36, 'data');
  view.setUint32(40, dataSize, true);

  for (let i = 0; i < samples.length; i++) {
    const x = samples[i];
    const clamped = Number.isNaN(x) ? 0 : Math.min(1, Math.max(-1, x));
    const scaled = clamped >= 0 ? Math.round(clamped * 32767) : Math.round(clamped * 32768);
    view.setInt16(44 + i * 2, scaled, true);
  }
  return bytes;
}
