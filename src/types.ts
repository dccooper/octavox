export interface Note { pitch: number; start: number; dur: number; phonemes: string[] }
export interface Track { name: string; notes: Note[] }
export interface Song { tracks: Track[]; duration: number }
export interface Doll { name: string; voice: string; low: number; high: number; part: 'S'|'A'|'T'|'B'; formantScale: number }
export interface PhonemeSpec { vowel: boolean; f: [number,number,number,number]; bw: [number,number,number,number]; voice: number; noise: number; dur: number; mouth: string }
export interface Segment { code: string; start: number; end: number }
