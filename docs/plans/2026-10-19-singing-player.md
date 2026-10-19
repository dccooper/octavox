# Octavox Phase 1: singing player

**Goal:** Local web player: 8 ASCII dolls sing 3 SATB songs (EN/DE/SV) with formant voices + phoneme lyrics; mute/solo; WAV export.
**Architecture:** pre-render per doll in pure TS (no Web Audio outside `src/ui.ts`, `src/main.ts`), play via BufferSource+Gain. See SPEC.md Architecture.
**Tech stack:** TypeScript strict, ESM, Node 22, Vite, Vitest, tsx. No other deps.
**Spec:** SPEC.md
**Review plan:** docs/plans/2026-10-19-singing-player.review.md
**Detail:** contracts
**Target-min:** 11

Global constraints:
- Test: `npx vitest run`; type check `npx tsc --noEmit`. Tests live in `tests/*.test.ts`.
- Shared types only from `src/types.ts` (T0). Times in seconds, pitch = MIDI note number, default sample rate 22050.
- MIDI ranges: Boulder 40-60, Fennimore 43-63, Quill 47-67, Marguerite 52-72, Juniper 54-74, Wren 57-77, Clementine 59-79, Tinsel 61-81.
- Phoneme codes: vowels AA AE AH AO AW AY EH ER EY IH IY OW OY UH UW UE OE; consonants B CH D DH F G HH JH K L M N NG P R S SH T TH V W Y Z ZH.
- Songs in `songs/`, served by Vite at `/<file>` (`publicDir: 'songs'`).

## Main diagram

```mermaid
flowchart LR
  MID["songs/*.mid"] --> MIDI[midi.ts]
  MIDI --> CH[choir.ts]
  CH --> SY[synth.ts]
  PH[phonemes.ts] --> SY
  SY --> UI[ui.ts + main.ts]
  SY --> WAV[wav.ts]
  ART[art.ts] --> UI
  PH --> UI
  TOOL[tools/phonemize.ts] -.-> MID
```

## File structure
One file per task Owns line; see SPEC Project Structure.

## Task graph

```mermaid
flowchart LR
  T0[skeleton]
  T1[phonemes]
  T2[midi]
  T3[choir]
  T4[wav]
  T5[art]
  T6[synth]
  T7[ui]
  T8[phonemize]
  T9[songs]
  T10[e2e]
  %% taskgraph
  T2
  T8
  T8 --> T9
  T1 --> T9
  T9 --> T10
  T6
  T3
  T4
```

```mermaid
%% schedule
gantt
  title Predicted schedule (mm:ss)
  dateFormat X
  axisFormat %M:%S
  section lane 1
  T8 phonemize :t8, 0, 172s
  T9 songs :t9, 172, 105s
  T10 e2e :t10, 277, 133s
  section lane 2
  T7 ui :t7, 0, 141s
  section lane 3
  T6 synth :t6, 0, 140s
  section lane 4
  T2 midi :t2, 0, 138s
  section lane 5
  T1 phonemes :t1, 0, 136s
  section lane 6
  T3 choir :t3, 0, 100s
  section lane 7
  T5 art :t5, 0, 94s
  section lane 8
  T0 skeleton :t0, 0, 93s
  section lane 9
  T4 wav :t4, 0, 93s
```

critical path: T8 → T9 → T10 (6.8 min) · peak width 9 · predicted build 6.8 min · predicted total ≈ 10.3 min (target ✓)

## Predicted schedule

## Skeleton

### T0 skeleton · Complexity 1 · Est. context 22k
**Owns:** package.json, tsconfig.json, vite.config.ts, src/types.ts
**Components:** 1
**LOC owned:** 60
**Tests:** fast
**Kind:** mechanical
**Model:** haiku
**Produces:** types.Note · types.Track · types.Song · types.Doll · types.PhonemeSpec · types.Segment
**Test code:** none beyond `npx tsc --noEmit` passing and `npx vitest run --passWithNoTests` exiting 0.
**Steps:** write files; `npm install -D vite vitest typescript tsx`; run both commands.
**Notes:** package.json `"type":"module"`, scripts `test: vitest run`, `dev: vite`. tsconfig strict, target ES2022, module ESNext, moduleResolution bundler, lib ES2022+DOM, include src tests tools. vite.config.ts: `export default { publicDir: 'songs' }`. types.ts exactly:
`export interface Note { pitch: number; start: number; dur: number; phonemes: string[] }`
`export interface Track { name: string; notes: Note[] }`
`export interface Song { tracks: Track[]; duration: number }`
`export interface Doll { name: string; voice: string; low: number; high: number; part: 'S'|'A'|'T'|'B'; formantScale: number }`
`export interface PhonemeSpec { vowel: boolean; f: [number,number,number,number]; bw: [number,number,number,number]; voice: number; noise: number; dur: number; mouth: string }`
`export interface Segment { code: string; start: number; end: number }`

## Core library (pure TS)
**Probe entry:** call=src/phonemes.segmentNote · call=src/midi.parseMidi · call=src/choir.allocate · call=src/synth.renderVoice · call=src/wav.encodeWav

### T1 phonemes · Complexity 4 · Est. context 30k
**Owns:** src/phonemes.ts, tests/phonemes.test.ts
**Components:** 2
**LOC owned:** 170
**Tests:** fast
**Model:** sonnet
**Produces:** phonemes.PHONEMES: Record<string, PhonemeSpec> · phonemes.phoneme(code: string) -> PhonemeSpec · phonemes.segmentNote(note: Note) -> Segment[] · phonemes.mouthFor(code: string | null) -> string
e.g. phoneme('AA') -> {vowel:true, f:[730,1090,2440,3400], bw:[80,90,120,200], voice:1, noise:0, dur:0, mouth:'O'}
e.g. phoneme('QQ') -> phoneme('AA')
e.g. segmentNote({pitch:60,start:1,dur:1,phonemes:['S','AY']}) -> [{code:'S',start:1,end:1.08},{code:'AY',start:1.08,end:2}]
e.g. segmentNote({pitch:60,start:0,dur:0.5,phonemes:[]}) -> [{code:'AA',start:0,end:0.5}]
e.g. mouthFor('IY') -> '-' · mouthFor('T') -> '=' · mouthFor(null) -> '.'
**Review Focus:** `test_tiny_note_scaling`: {start:0,dur:0.1,phonemes:['S','T','R','IY','NG','K','S']} gives consonants ≤ 0.05 s total each side and IY > 0; segments contiguous, first.start=note.start, last.end=note.start+dur. `test_no_vowel`: ['S','T'] -> consonants then AA fills the remainder.
**Test code:** `test_all_codes` every global-constraint code is in PHONEMES with f ascending and bw>0; `test_vowel_formants` AA/IY/UW F1,F2 = 730/1090, 270/2290, 300/870; `test_mouths` O: AA AE AH AO AW AY; o: UW UH OW OY UE OE; -: IY IH EH EY ER; '=' every consonant; plus the e.g. lines.
**Notes:** consonant dur: fricatives/affricates (S SH F TH HH Z V ZH DH CH JH) 0.08, stops (P B T D K G) 0.05, others 0.06. Leading consonants (before first vowel) run from note.start; trailing (after last vowel) end at note end; first..last vowel span fills the middle, vowels share the remainder after inner consonants equally. If consonants exceed 50% of dur, scale them down to 50%. Fricative noise:1 voice:0 (Z V ZH DH voice:0.5). Formants: Peterson-Barney male averages; consonants use their locus values.

### T2 midi · Complexity 5 · Est. context 32k
**Owns:** src/midi.ts, tests/midi.test.ts
**Components:** 2
**LOC owned:** 190
**Tests:** fast
**Model:** sonnet
**Produces:** midi.parseMidi(data: Uint8Array) -> Song · midi.writeMidi(song: Song) -> Uint8Array
e.g. parseMidi(writeMidi({tracks:[{name:'S',notes:[{pitch:67,start:0,dur:0.5,phonemes:['S','AY']}]}],duration:0.5})) -> {tracks:[{name:'S',notes:[{pitch:67,start:0,dur:0.5,phonemes:['S','AY']}]}],duration:0.5}
e.g. note with no lyric event -> phonemes: []
e.g. writeMidi({tracks:[{name:'S',notes:[{pitch:67,start:0,dur:0.5,phonemes:['S','AY']}]}],duration:0.5}) -> Uint8Array starting 'MThd', format 1, 2 tracks, ppq 480
**Review Focus:** `test_running_status` note-ons using running status parse; `test_tempo_change` tempo 500000 then 250000 at tick 960 (ppq 480): note at tick 1440 starts at 1.25 s; `test_note_on_vel0` vel-0 note-on ends a note; `test_format0` single-track file with notes on 2 channels -> one Track; `test_truncated` throws Error('bad midi') on cut-off data, no hang.
**Test code:** round-trip of a 4-track song (times on the 1/960 s grid) is deep-equal; the e.g. lines.
**Notes:** writeMidi: format 1, ppq 480, tempo 500000, conductor track 0 holds tempo; one MTrk per Track with name meta (FF 03) then for each note a lyric (FF 05, phonemes joined by ' ') right before its note-on. parseMidi: lyric at the same tick as a note-on attaches to that note; skip tracks with no notes; sysex/other metas ignored; duration = last note end.

### T3 choir · Complexity 3 · Est. context 24k
**Owns:** src/choir.ts, tests/choir.test.ts
**Components:** 1
**LOC owned:** 80
**Tests:** fast
**Model:** sonnet
**Produces:** choir.DOLLS: Doll[] · choir.foldIntoRange(pitch: number, low: number, high: number) -> number · choir.allocate(song: Song) -> Record<string, Note[]>
e.g. foldIntoRange(36, 40, 60) -> 48 · foldIntoRange(84, 61, 81) -> 72 · foldIntoRange(50, 40, 60) -> 50
e.g. allocate(4-track S,A,T,B song) -> keys = 8 doll names; Tinsel and Clementine get the S notes (pitch folded), Boulder and Fennimore the B notes
**Review Focus:** `test_named_parts` tracks named 'Bass','Tenor','Alto','Soprano' in that order map by name; `test_unnamed` unnamed tracks map by order S,A,T,B; `test_three_tracks` missing part -> its dolls get []; `test_all_in_range` every allocated pitch within its doll range.
**Notes:** DOLLS in SPEC Ensemble order with parts per SPEC allocation table; formantScale Boulder 0.95, Fennimore 0.98, Quill 1.0, Marguerite 1.08, Juniper 1.1, Wren 1.14, Clementine 1.15, Tinsel 1.18. Name match: case-insensitive first letter of soprano/alto/tenor/bass word in track name. Notes are copied, not shared.

### T4 wav · Complexity 2 · Est. context 20k
**Owns:** src/wav.ts, tests/wav.test.ts
**Components:** 1
**LOC owned:** 60
**Tests:** fast
**Kind:** mechanical
**Model:** haiku
**Produces:** wav.mixdown(buffers: Float32Array[], gains: number[]) -> Float32Array · wav.encodeWav(samples: Float32Array, sampleRate: number) -> Uint8Array
e.g. mixdown([new Float32Array([0.5,0.5]), new Float32Array([0.25])], [1,0]) -> Float32Array [0.5,0.5]
e.g. mixdown([new Float32Array([0.8]), new Float32Array([0.8])], [1,1]) -> [0.99] (peak > 0.99 scaled to 0.99)
e.g. encodeWav(new Float32Array(10), 22050).length -> 64
**Test code:** `test_header` bytes 0-3 'RIFF', 8-11 'WAVE', format 1, channels 1, rate 22050, bits 16, data size = 2*n; `test_clip` 1.5 -> 32767, -1.5 -> -32768; plus the e.g. lines.
**Notes:** output length = longest buffer; 16-bit PCM mono, little-endian.

### T5 art · Complexity 2 · Est. context 20k
**Owns:** src/art.ts, tests/art.test.ts
**Components:** 1
**LOC owned:** 70
**Tests:** fast
**Kind:** mechanical
**Model:** haiku
**Produces:** art.ART: Record<string, string[]> · art.drawDoll(name: string, mouth: string, muted: boolean) -> string
e.g. drawDoll('Tinsel','O',false) contains '( o o )' and '( O )'
e.g. drawDoll('Tinsel','O',true) contains '( - - )' and '(   )'
**Test code:** `test_eight` keys = the 8 doll names; `test_slots` each art has exactly one 'o o' and one 'M'; `test_distinct` no two arts equal; `test_width` all lines of a doll pad to the same length; plus the e.g. lines.
**Notes:** art = SPEC Ensemble drafts, one string per line. Muted: eyes '- -', mouth ' '.

### T6 synth · Complexity 7 · Est. context 40k
**Owns:** src/synth.ts, tests/synth.test.ts
**Components:** 2
**LOC owned:** 200
**Tests:** fast
**Model:** sonnet
**Consumes:** phonemes.phoneme(code: string) -> PhonemeSpec (T1) · phonemes.segmentNote(note: Note) -> Segment[] (T1)
**Produces:** synth.renderVoice(notes: Note[], opts: {sampleRate: number; duration: number; lofi: boolean; formantScale: number}) -> Float32Array
e.g. renderVoice([], {sampleRate:22050,duration:1,lofi:false,formantScale:1}) -> Float32Array(22050) all zeros
e.g. renderVoice([{pitch:69,start:0,dur:1,phonemes:['AA']}], {sampleRate:22050,duration:2,lofi:true,formantScale:1}).length -> 44100
**Review Focus:** `test_pitch` A4 'AA' 1 s, lofi off: autocorrelation f0 over 0.3-0.7 s = 440 ±1%; `test_formants` pitch 45 'AA' / 'IY' / 'UW' 1 s: smoothed spectrum peaks within ±10% of F1,F2; `test_silence_outside` samples before note.start and after note end + 0.06 s are 0; `test_peak` 4 overlapping-in-time renders each have max |x| ≤ 1; `test_scale` formantScale 1.2 shifts measured F1 of 'AA' up 20% ±10%; `test_nan` no NaN for pitch 81 at 22050 Hz.
**Notes:** Glottal pulse train (Rosenberg or band-limited saw) f0 = 440·2^((p-69)/12), vibrato 5.5 Hz ±30 cents fading in from 0.2 s into the note; white noise for `noise`; 4 cascaded two-pole resonators per SPEC; formants and amps linear-interpolate over 30 ms at segment boundaries; envelope attack 20 ms release 50 ms; lofi = 6-bit quantize + sample-hold every 2nd sample. Write the f0/spectrum helpers inside the test file.

## Player and tools
**Probe entry:** run=npx tsx tools/phonemize.ts

### T7 ui · Complexity 5 · Est. context 38k
**Owns:** src/player.ts, src/ui.ts, src/main.ts, index.html, tests/player.test.ts
**Components:** 2
**LOC owned:** 210
**Tests:** fast
**Model:** sonnet
**Consumes:** midi.parseMidi(data: Uint8Array) -> Song (T2) · choir.allocate(song: Song) -> Record<string, Note[]> (T3) · choir.DOLLS: Doll[] (T3) · synth.renderVoice(notes: Note[], opts: {sampleRate: number; duration: number; lofi: boolean; formantScale: number}) -> Float32Array (T6) · wav.mixdown(buffers: Float32Array[], gains: number[]) -> Float32Array (T4) · wav.encodeWav(samples: Float32Array, sampleRate: number) -> Uint8Array (T4) · art.drawDoll(name: string, mouth: string, muted: boolean) -> string (T5) · phonemes.segmentNote(note: Note) -> Segment[] (T1) · phonemes.mouthFor(code: string | null) -> string (T1)
**Produces:** player.gainsFor(names: string[], muted: Set<string>, solo: string | null) -> number[] · player.segmentAt(segs: Segment[], t: number) -> Segment | null
e.g. gainsFor(['A','B','C'], new Set(['B']), null) -> [1,0,1] · gainsFor(['A','B','C'], new Set(), 'C') -> [0,0,1]
e.g. segmentAt([{code:'S',start:1,end:1.08}], 1.05) -> that segment · segmentAt([...], 2) -> null
**Review Focus:** `test_solo_overrides_mute` solo of a muted doll -> only it at 1; `test_segment_boundary` t == end -> next segment or null (half-open [start,end)); `test_xss` doll names/lyrics rendered with textContent, never innerHTML.
**Notes:** Page: song `<select>` (silent-night.mid, o-tannenbaum.mid, helan-gar.mid), Play/Pause, lo-fi checkbox (default on), Render WAV, grid of 8 `<pre>` + syllable line. On load/select: fetch, parse, allocate, render each doll (show "rendering…", log ms to console), AudioBuffer at 22050, BufferSource→Gain per doll. Click toggles mute, shift-click solo. rAF loop: t = ctx.currentTime − startTime; mouth = mouthFor(segmentAt(...)?.code ?? null). WAV = mixdown(current gains) → Blob download `<song>.wav`.

### T8 phonemize · Complexity 5 · Est. context 34k
**Owns:** tools/phonemize.ts, tests/phonemize.test.ts
**Components:** 2
**LOC owned:** 170
**Tests:** slow
**Model:** sonnet
**Consumes:** midi.parseMidi(data: Uint8Array) -> Song (T2) · midi.writeMidi(song: Song) -> Uint8Array (T2)
**Produces:** phonemize.splitSyllables(phonemes: string[], count: number) -> string[][] · phonemize.ipaToCodes(ipa: string) -> string[] · phonemize CLI `npx tsx tools/phonemize.ts IN.mid LYRICS.txt --lang LANG > OUT.mid`
e.g. splitSyllables(['S','AY','L','AH','N','T'], 2) -> [['S','AY'],['L','AH','N','T']]
e.g. splitSyllables(['HH','OW','L','IY'], 3) -> [['HH','OW'],['L','IY'],['IY']]
e.g. ipaToCodes('ˈnaɪt') -> ['N','AY','T']
**Review Focus:** `test_two_consonants_between` ['AA','N','T','AA'],2 -> [['AA','N'],['T','AA']]; `test_more_vowels` 3 nuclei into 2 -> extra joins last; `test_melisma` token '_' gives the note the previous syllable's last vowel; `test_espeak_missing` clear error 'espeak-ng not found'; `test_cli_roundtrip` (slow, real espeak-ng) 'S: Si-lent night' on a 3-note track -> lyrics 'S AY' 'L AH N T' 'N AY T'.
**Notes:** Lyrics file lines `S|A|T|B: tokens`; part letter picks the nth track (order S,A,T,B). Tokens split on spaces; punctuation stripped; '-' splits syllables; each syllable takes the part's next note in time order. espeak-ng `-q --ipa -v LANG WORD` per word via child_process, strip stress ˈˌ and length ː. Between nuclei: 1 consonant -> next, ≥2 -> first to previous, rest to next. Fewer nuclei than syllables: extra syllables get [last vowel].

### T9 songs · Complexity 5 · Est. context 36k
**Owns:** songs/silent-night.mid, songs/o-tannenbaum.mid, songs/helan-gar.mid, songs/*.lyrics.txt, songs/SOURCES.md, tests/songs.test.ts
**Components:** 1
**LOC owned:** 120
**Tests:** fast
**Model:** sonnet
**Consumes:** phonemize CLI (T8) · midi.parseMidi(data: Uint8Array) -> Song (T2) · phonemes.PHONEMES: Record<string, PhonemeSpec> (T1)
**Produces:** songs/*.mid files
**Review Focus:** `test_four_parts` each song parses to 4 non-empty tracks; `test_lyrics_coverage` ≥ 90% of S notes have phonemes; `test_known_codes` every phoneme is a PHONEMES key; `test_ranges` S notes mostly within 60-81 (pre-fold sanity).
**Notes:** Prefer public-domain SATB MIDI from CPDL (cpdl.org); record URL + license in SOURCES.md. If none usable, write an original simple 4-part harmonization with writeMidi in a throwaway script outside the repo. Silent Night EN, O Tannenbaum DE (`-v de`), Helan går SV (`-v sv`); first verse only. Hand-fix bad espeak output in the lyrics file, not the code. Never use material from TE firmware.

### T10 e2e · Complexity 3 · Est. context 30k
**Owns:** tests/e2e.test.ts
**Components:** 1
**LOC owned:** 60
**Tests:** slow
**Model:** sonnet
**Consumes:** midi.parseMidi(data: Uint8Array) -> Song (T2) · choir.allocate(song: Song) -> Record<string, Note[]> (T3) · synth.renderVoice(notes: Note[], opts: {sampleRate: number; duration: number; lofi: boolean; formantScale: number}) -> Float32Array (T6) · wav.mixdown(buffers: Float32Array[], gains: number[]) -> Float32Array (T4) · wav.encodeWav(samples: Float32Array, sampleRate: number) -> Uint8Array (T4)
**Review Focus:** `test_each_song` each song renders 8 non-silent buffers of length duration·22050 and a valid WAV; `test_render_time` Silent Night full render < 5 s (log ms); writes nothing to the repo.

## Review Focus
- Core library: library/parser · deep, numeric, encoding, state. Risks: MIDI running status, tempo maps, truncated files; DSP NaN, clipping, pitch drift; segmentation of very short notes.
- Player: web UI · protocol, encoding (XSS via textContent). Risks: mouth/audio desync (use ctx.currentTime), mute during playback.
- Tools: CLI · protocol, encoding, file. Risks: IPA Unicode, missing espeak-ng, lyric/note misalignment.

## Self-review
SPEC coverage: vision, technology stack, the ensemble, project structure, development conventions, testing strategy, ✅ always, ⚠️ ask first, 🚫 never, current phase, assumptions and decision log are all honoured by T0-T10 as constraints (no section needs its own task).
Coverage: SPEC Phase 1 items 1-6 → T1-T10; item 7 (A/B by ear) manual; item 8 (firmware brief) separate track. Types only from T0. Edges only where tests run real code.
