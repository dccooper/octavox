// Shared shape for score importers (docs/features/song-import.md): one Line per vocal part/voice.
// notes: [midi, beats], midi 0 = rest. lyrics: .song.json syntax (syl-la-bles, '_' holds), one token per sounding note, or ''.
// fermatas: beats (from the start) where a fermata note ends; MusicXML only.
export interface Line { id: string; name: string; notes: [number, number][]; lyrics: string; fermatas?: number[] }
export interface Lines { title: string; composer: string; bpm: number; lines: Line[] }
