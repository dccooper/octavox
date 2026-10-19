import type { Note, PhonemeSpec, Segment } from './types';

type F4 = [number, number, number, number];
const BW: F4 = [80, 90, 120, 200];

function v(f: F4, mouth: string, bw: F4 = BW): PhonemeSpec {
  return { vowel: true, f, bw, voice: 1, noise: 0, dur: 0, mouth };
}
function c(f: F4, dur: number, voice: number, noise: number): PhonemeSpec {
  return { vowel: false, f, bw: [100, 120, 160, 250], voice, noise, dur, mouth: '=' };
}

const FR = 0.08;
const ST = 0.05;
const OT = 0.06;

export const PHONEMES: Record<string, PhonemeSpec> = {
  AA: v([730, 1090, 2440, 3400], 'O'),
  AE: v([660, 1720, 2410, 3400], 'O'),
  AH: v([640, 1190, 2390, 3400], 'O'),
  AO: v([570, 840, 2410, 3400], 'O'),
  AW: v([700, 1100, 2450, 3400], 'O'),
  AY: v([720, 1200, 2450, 3400], 'O'),
  EH: v([530, 1840, 2480, 3400], '-'),
  ER: v([490, 1350, 1690, 3400], '-'),
  EY: v([480, 1950, 2500, 3400], '-'),
  IH: v([390, 1990, 2550, 3400], '-'),
  IY: v([270, 2290, 3010, 3600], '-'),
  OW: v([450, 880, 2430, 3400], 'o'),
  OY: v([480, 880, 2440, 3400], 'o'),
  UH: v([440, 1020, 2240, 3400], 'o'),
  UW: v([300, 870, 2240, 3400], 'o'),
  UE: v([280, 1700, 2150, 3400], 'o'),
  OE: v([420, 1500, 2300, 3400], 'o'),
  // fricatives / affricates (noise)
  S: c([300, 1400, 5000, 6000], FR, 0, 1),
  SH: c([300, 1800, 3000, 5500], FR, 0, 1),
  F: c([300, 1200, 2800, 5000], FR, 0, 1),
  TH: c([300, 1400, 2800, 5500], FR, 0, 1),
  HH: c([500, 1500, 2500, 3500], FR, 0, 1),
  Z: c([300, 1400, 5000, 6000], FR, 0.5, 1),
  V: c([300, 1100, 2400, 4500], FR, 0.5, 1),
  ZH: c([300, 1800, 3000, 5500], FR, 0.5, 1),
  DH: c([300, 1300, 2700, 5000], FR, 0.5, 1),
  CH: c([300, 1800, 3000, 5500], FR, 0, 1),
  JH: c([300, 1800, 3000, 5500], FR, 0.5, 1),
  // stops
  P: c([300, 800, 2300, 3400], ST, 0, 0.6),
  B: c([200, 800, 2300, 3400], ST, 0.7, 0.2),
  T: c([300, 1700, 2600, 3500], ST, 0, 0.8),
  D: c([200, 1700, 2600, 3500], ST, 0.7, 0.2),
  K: c([300, 1800, 2400, 3500], ST, 0, 0.7),
  G: c([200, 1800, 2400, 3500], ST, 0.7, 0.2),
  // sonorants
  L: c([360, 1300, 2700, 3400], OT, 1, 0),
  M: c([250, 1100, 2200, 3300], OT, 1, 0),
  N: c([250, 1500, 2500, 3400], OT, 1, 0),
  NG: c([250, 1900, 2500, 3400], OT, 1, 0),
  R: c([350, 1300, 1600, 3300], OT, 1, 0),
  W: c([300, 700, 2200, 3300], OT, 1, 0),
  Y: c([260, 2070, 3020, 3600], OT, 1, 0),
};

export function phoneme(code: string): PhonemeSpec {
  return PHONEMES[code] ?? PHONEMES.AA;
}

export function mouthFor(code: string | null): string {
  return code === null ? '.' : phoneme(code).mouth;
}

export function segmentNote(note: Note): Segment[] {
  const codes = note.phonemes.length ? [...note.phonemes] : ['AA'];
  if (!codes.some((k) => phoneme(k).vowel)) codes.push('AA');
  const isV = codes.map((k) => phoneme(k).vowel);
  const len = codes.map((k, i) => (isV[i] ? 0 : phoneme(k).dur));
  const innerVowels = isV.filter(Boolean).length;
  let total = len.reduce((a, b) => a + b, 0);
  const cap = note.dur * 0.5;
  if (total > cap) {
    const s = cap / total;
    for (let i = 0; i < len.length; i++) len[i] *= s;
    total = cap;
  }
  const vlen = (note.dur - total) / innerVowels;
  const segs: Segment[] = [];
  let t = note.start;
  codes.forEach((code, i) => {
    const end = i === codes.length - 1 ? note.start + note.dur : t + (isV[i] ? vlen : len[i]);
    segs.push({ code, start: t, end });
    t = end;
  });
  return segs;
}
