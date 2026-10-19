import { describe, it, expect } from 'vitest';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { parseMidi } from '../src/midi';
import { allocate, DOLLS } from '../src/choir';
import { renderVoice } from '../src/synth';
import { mixdown, encodeWav } from '../src/wav';

const SR = 22050;
const SONGS = ['silent-night.mid', 'o-tannenbaum.mid', 'helan-gar.mid'];

function renderSong(file: string) {
  const song = parseMidi(new Uint8Array(readFileSync(new URL(`../songs/${file}`, import.meta.url))));
  const alloc = allocate(song);
  const t0 = performance.now();
  const bufs = DOLLS.map((d, voice) =>
    renderVoice(alloc[d.name] ?? [], { sampleRate: SR, duration: song.duration + 0.5, lofi: true, formantScale: d.formantScale, voice }),
  );
  const ms = performance.now() - t0;
  const mix = mixdown(bufs, bufs.map(() => 1));
  return { song, bufs, mix, ms, wav: encodeWav(mix, SR) };
}

describe('e2e', { timeout: 60000 }, () => {
  for (const file of SONGS) {
    it(`test_each_song ${file}`, () => {
      const { song, bufs, mix, ms, wav } = renderSong(file);
      console.info(`${file}: render ${ms.toFixed(0)} ms`);
      const len = Math.round((song.duration + 0.5) * SR);
      expect(bufs).toHaveLength(8);
      for (const b of bufs) {
        expect(b.length).toBe(len);
        let sum = 0;
        let bad = false;
        for (let i = 0; i < b.length; i++) {
          if (Number.isNaN(b[i])) bad = true;
          sum += b[i] * b[i];
        }
        expect(bad).toBe(false);
        expect(Math.sqrt(sum / b.length)).toBeGreaterThan(1e-4);
      }
      let peak = 0;
      for (let i = 0; i < mix.length; i++) {
        expect(Number.isNaN(mix[i])).toBe(false);
        peak = Math.max(peak, Math.abs(mix[i]));
      }
      expect(peak).toBeLessThanOrEqual(0.99 + 1e-6);
      expect(String.fromCharCode(...wav.subarray(0, 4))).toBe('RIFF');
      expect(wav.length).toBe(44 + 2 * mix.length);
    });
  }

  it('test_render_time: Silent Night under 5 s', () => {
    const { ms, mix } = renderSong('silent-night.mid');
    console.info(`silent-night total render of 8 voices: ${ms.toFixed(0)} ms`);
    expect(ms).toBeLessThan(5000);
    if (process.env.OCTAVOX_WAV === '1') {
      mkdirSync('/tmp/claude-1000/octavox-out', { recursive: true });
      writeFileSync('/tmp/claude-1000/octavox-out/silent-night.wav', encodeWav(mix, SR));
    }
  });
});
