import type { Note, PhonemeSpec, Segment } from './types';

type F4 = [number, number, number, number];
// Choir videos: every vowel has the same upper formants (peaks near 2.78 and 3.7 kHz); only F1 and F2 move.
// Values fitted to the reference spectrum (choir-match-2.md).
export const VOWEL_F3 = 2780;
export const VOWEL_F4 = 3700;
const VOWEL_BW3 = 120;
const VOWEL_BW4 = 350; // F4 wider than before (fitted)
const BW: F4 = [80, 90, VOWEL_BW3, VOWEL_BW4];

function v(f: F4, mouth: string, bw: F4 = BW, glide?: F4): PhonemeSpec {
  return { vowel: true, f, bw, voice: 1, noise: 0, dur: 0, mouth, ...(glide ? { glide } : {}) };
}
// Diphthong end targets (Choir reference shows ~0.2 s glides part-way through the note).
const G_IH: F4 = [390, 1990, VOWEL_F3, VOWEL_F4];
const G_IY: F4 = [300, 2200, VOWEL_F3, VOWEL_F4];
const G_UH: F4 = [400, 900, VOWEL_F3, VOWEL_F4];
const G_UW: F4 = [320, 800, VOWEL_F3, VOWEL_F4];
function c(f: F4, dur: number, voice: number, noise: number, extra: Partial<PhonemeSpec> = {}): PhonemeSpec {
  return { vowel: false, f, bw: [100, 120, 160, 250], voice, noise, dur, mouth: '=', ...extra };
}

// ponytail: Klatt inherent durations x 0.8 (Chimera's sung-consonant factor), seconds
const CL = 0.65; // stop closure fraction
// Frication bands (centre, width): place of articulation lives here.
const B_S: [number, number] = [5500, 2500];
const B_SH: [number, number] = [3200, 1600];
const B_F: [number, number] = [4000, 6000]; // broad and quiet
const B_TH: [number, number] = [4500, 6000];
const B_LAB: [number, number] = [900, 900]; // P B
const B_ALV: [number, number] = [4500, 2500]; // T D
const B_VEL: [number, number] = [2200, 1000]; // K G
const NASAL_BW: F4 = [100, 400, 500, 600]; // wide upper formants: dark murmur

export const PHONEMES: Record<string, PhonemeSpec> = {
  AA: v([730, 1090, VOWEL_F3, VOWEL_F4], 'O'),
  AE: v([660, 1720, VOWEL_F3, VOWEL_F4], 'O'),
  AH: v([640, 1190, VOWEL_F3, VOWEL_F4], 'O'),
  AO: v([570, 840, VOWEL_F3, VOWEL_F4], 'O'),
  AW: v([700, 1220, VOWEL_F3, VOWEL_F4], 'O', BW, G_UH),
  AY: v([720, 1200, VOWEL_F3, VOWEL_F4], 'O', BW, G_IH),
  EH: v([530, 1840, VOWEL_F3, VOWEL_F4], '-'),
  ER: v([490, 1350, 1690, VOWEL_F4], '-'),
  EY: v([480, 1850, VOWEL_F3, VOWEL_F4], '-', BW, G_IY),
  IH: v([390, 1990, VOWEL_F3, VOWEL_F4], '-'),
  IY: v([270, 2290, VOWEL_F3, VOWEL_F4], '-'),
  OW: v([500, 1000, VOWEL_F3, VOWEL_F4], 'o', BW, G_UW),
  OY: v([480, 880, VOWEL_F3, VOWEL_F4], 'o', BW, G_IH),
  UH: v([440, 1020, VOWEL_F3, VOWEL_F4], 'o'),
  UW: v([300, 870, VOWEL_F3, VOWEL_F4], 'o'),
  UE: v([280, 1700, VOWEL_F3, VOWEL_F4], 'o'),
  OE: v([420, 1500, VOWEL_F3, VOWEL_F4], 'o'),
  // fricatives / affricates (noise)
  S: c([300, 1400, 5000, 6000], 0.084, 0, 1, { band: B_S, crisp: true }),
  SH: c([300, 1800, 3000, 5500], 0.084, 0, 1, { band: B_SH }),
  F: c([300, 1200, 2800, 5000], 0.080, 0, 0.4, { band: B_F }),
  TH: c([300, 1400, 2800, 5500], 0.072, 0, 0.4, { band: B_TH }),
  HH: c([500, 1500, 2500, 3500], 0.064, 0, 0.5, { band: [1500, 3000] }),
  Z: c([300, 1400, 5000, 6000], 0.060, 0.5, 1, { band: B_S, crisp: true }),
  V: c([300, 1100, 2400, 4500], 0.048, 0.5, 0.4, { band: B_F }),
  ZH: c([300, 1800, 3000, 5500], 0.056, 0.5, 1, { band: B_SH }),
  DH: c([300, 1300, 2700, 5000], 0.040, 0.5, 0.4, { band: B_TH }),
  CH: c([300, 1800, 3000, 5500], 0.100, 0, 1, { band: B_SH }),
  JH: c([300, 1800, 3000, 5500], 0.080, 0.5, 1, { band: B_SH }),
  // stops: closure, burst in a place band, then (voiceless) aspiration into the vowel
  P: c([300, 800, 2300, 3400], 0.068, 0, 0.6, { band: B_LAB, closure: CL, aspirated: true }),
  B: c([200, 800, 2300, 3400], 0.068, 0.7, 0.4, { band: B_LAB, closure: CL }),
  T: c([300, 1700, 2600, 3500], 0.060, 0, 0.8, { band: B_ALV, crisp: true, closure: CL, aspirated: true }),
  D: c([200, 1700, 2600, 3500], 0.060, 0.7, 0.4, { band: B_ALV, crisp: true, closure: CL }),
  K: c([300, 1800, 2400, 3500], 0.064, 0, 0.7, { band: B_VEL, closure: CL, aspirated: true }),
  G: c([200, 1800, 2400, 3500], 0.064, 0.7, 0.4, { band: B_VEL, closure: CL }),
  // sonorants: nasals are quiet and dark, liquids/glides sit 6 dB under vowels
  L: c([360, 1300, 2700, 3400], 0.064, 1, 0, { level: 0.5 }),
  M: { ...c([250, 1100, 2200, 3300], 0.056, 1, 0, { level: 0.25 }), bw: NASAL_BW },
  N: { ...c([250, 1500, 2500, 3400], 0.048, 1, 0, { level: 0.25 }), bw: NASAL_BW },
  NG: { ...c([250, 1900, 2500, 3400], 0.076, 1, 0, { level: 0.25 }), bw: NASAL_BW },
  R: c([350, 1300, 1600, 3300], 0.064, 1, 0, { level: 0.5 }),
  W: c([300, 700, 2200, 3300], 0.064, 1, 0, { level: 0.5 }),
  Y: c([260, 2070, 3020, 3600], 0.064, 1, 0, { level: 0.5 }),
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
