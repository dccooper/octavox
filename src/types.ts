export interface Note { pitch: number; start: number; dur: number; phonemes: string[] }
export interface Track { name: string; notes: Note[] }
export interface Song { tracks: Track[]; duration: number }
export interface Doll { name: string; voice: string; low: number; high: number; part: 'S'|'A'|'T'|'B'; formantScale: number }
export interface PhonemeSpec {
  vowel: boolean; f: [number,number,number,number]; bw: [number,number,number,number]; voice: number; noise: number; dur: number; mouth: string;
  band?: [number, number]; // frication/burst band-pass: centre Hz, bandwidth Hz
  closure?: number; // stops: fraction of the segment that is closure (silence or voice bar) before the burst
  aspirated?: boolean; // voiceless stops: delay voicing into the next vowel
  crisp?: boolean; // sibilant frication: boosted and mixed after the lofi low-pass
  level?: number; // voice-branch gain relative to vowels (consonants only; default 0.5)
  glide?: [number,number,number,number]; // diphthongs: formants move from f to glide during the note
}
export interface Segment { code: string; start: number; end: number }
