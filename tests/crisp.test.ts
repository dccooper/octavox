import { describe, it, expect } from 'vitest';
import { renderVoice } from '../src/synth';
import { PHONEMES } from '../src/phonemes';

const SR = 22050;
const N = 441; // 20 ms frames

// Total power and power above 5 kHz of one frame (naive DFT, Hann window).
function frame(x: Float32Array, i0: number): { tot: number; hi: number } {
  let tot = 0, hi = 0;
  for (let k = 1; k < N / 2; k++) {
    let re = 0, im = 0;
    for (let n = 0; n < N; n++) {
      const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * n) / N);
      const a = (2 * Math.PI * k * n) / N;
      re += x[i0 + n] * w * Math.cos(a);
      im -= x[i0 + n] * w * Math.sin(a);
    }
    const p = re * re + im * im;
    tot += p;
    if ((k * SR) / N > 5000) hi += p;
  }
  return { tot, hi };
}
const db = (p: number) => 10 * Math.log10(p + 1e-30);

describe('crisp sibilants', () => {
  it('test_crisp_flag', () => {
    for (const c of ['S', 'Z', 'T', 'D']) expect(PHONEMES[c].crisp, c).toBe(true);
    for (const c of ['SH', 'F', 'K', 'AA']) expect(PHONEMES[c].crisp, c).toBeFalsy();
  });

  it('test_s_level_and_brightness_with_lofi', () => {
    const x = renderVoice([{ pitch: 60, start: 0.5, dur: 1, phonemes: ['S', 'AA'] }], { sampleRate: SR, duration: 2, lofi: true, formantScale: 1, voice: 0 });
    // S frame = the frame with the most energy above 5 kHz before the vowel settles
    let s = { tot: 0, hi: 0 };
    for (let i0 = 0; i0 < 0.6 * SR; i0 += N / 2) {
      const f = frame(x, i0);
      if (f.hi > s.hi) s = f;
    }
    const v = frame(x, Math.floor(1.0 * SR));
    const rel = db(s.tot) - db(v.tot);
    expect(rel).toBeGreaterThan(-20);
    expect(rel).toBeLessThan(-8);
    expect(s.hi / s.tot).toBeGreaterThan(0.3);
  });
});
