import { describe, it, expect } from 'vitest';
import { renderVoice, openQuotient, glottalPulse } from '../src/synth';

const SR = 22050;
const F0 = 200;

// H1-H2 (dB) of the differentiated glottal pulse at the open quotient for `midi`.
function h1h2(midi: number): number {
  const oq = openQuotient(midi);
  const x = new Float64Array(SR);
  let prev = 0;
  for (let i = 0; i < SR; i++) {
    const g = glottalPulse(((i * F0) / SR) % 1, oq);
    x[i] = g - prev;
    prev = g;
  }
  const mag = (f: number) => {
    let re = 0, im = 0;
    for (let i = 0; i < SR; i++) {
      const a = (2 * Math.PI * f * i) / SR;
      re += x[i] * Math.cos(a);
      im -= x[i] * Math.sin(a);
    }
    return Math.hypot(re, im);
  };
  return 20 * Math.log10(mag(F0) / mag(2 * F0));
}

describe('openQuotient', () => {
  it('test_h1h2_drop', () => {
    const drop = h1h2(48) - h1h2(72);
    expect(drop).toBeGreaterThanOrEqual(3);
    expect(drop).toBeLessThanOrEqual(5);
  });
  it('mid notes unchanged and clamped', () => {
    expect(openQuotient(60)).toBeCloseTo(0.56, 9);
    expect(openQuotient(40)).toBe(openQuotient(48));
    expect(openQuotient(90)).toBe(openQuotient(72));
  });
  it('test_monotonic', () => {
    for (let m = 36; m < 84; m++) expect(openQuotient(m + 1)).toBeLessThanOrEqual(openQuotient(m));
  });
  it('test_level_kept', () => {
    const PIN = 0.18316745346616514; // settled RMS measured at HEAD before this change
    const o = renderVoice([{ pitch: 69, start: 0, dur: 1, phonemes: ['AA'] }], { sampleRate: SR, duration: 1.2, lofi: false, formantScale: 1, reverb: false });
    let s = 0, n = 0;
    for (let i = Math.round(0.5 * SR); i < Math.round(0.9 * SR); i++) { s += o[i] * o[i]; n++; }
    const db = 20 * Math.log10(Math.sqrt(s / n) / PIN);
    expect(Math.abs(db)).toBeLessThan(1);
  });
  it('test_finite', () => {
    for (const pitch of [36, 84]) {
      const o = renderVoice([{ pitch, start: 0, dur: 0.5, phonemes: ['AA'] }], { sampleRate: SR, duration: 0.7, lofi: false, formantScale: 1 });
      expect(o.every(Number.isFinite)).toBe(true);
    }
  });
});

import { openQuotient as oqGuard } from '../src/synth';
import { it as itG, expect as expectG } from 'vitest';
itG('openQuotient stays finite for NaN/Infinity pitch', () => {
  for (const m of [NaN, Infinity, -Infinity]) expectG(Number.isFinite(oqGuard(m))).toBe(true);
});
