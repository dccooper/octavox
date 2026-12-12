# Ideas from Chimera: design and plan

**Goal:** Borrow three measured sound ideas from Chimera (per-consonant lengths, vowel on the beat, pitch-dependent H1−H2) while staying robotic, and add two assistant tools: a `.song.json` format an LLM can write, and a measured tuning loop.
**Architecture:** Pure TS changes in the existing render-ahead pipeline (`phonemes.ts` → `timing.ts` → `synth.ts`), plus two offline tools under `tools/`.
**Tech stack:** TypeScript (strict), Vitest, tsx. No new dependencies.
**Spec:** `docs/features/chimera-ideas.md`
**Detail:** contracts
**Target-min:** 11

## Design

User: Chimera wins on consonants and some vowels but is too human; stay robotic; both assist tools; vowels by measurement + A/B; AI orchestrator.

- Ruling: vibrato unchanged (because ours, 6 Hz / up to 40 cents, already matches Chimera's measured singer, 6.1 Hz / 39 cents; skipping vibrato on some notes is a human trait the user rejected).
- Ruling: vowel F1/F2 changes are the first tuning-loop experiment after this build, not a task here (because the loop is the tool built to judge them, and they need the user's ear).
- Ruling: onset consonants move before the beat by shifting the note (`start -= lead`, `dur += lead`) and shortening the previous note, so `segmentNote` stays unchanged (because then the audio and the UI mouths share one function and the 50% cap still holds).
- Ruling: `ARTIC` is removed (because the borrowed consonant time takes its place; the tuning loop can bring a detach back if the band error says so).
- Ruling: `.song.json` is converted offline to the existing `.mid` + `.lyrics.txt` (because the player, tests and song checks already work on those; no new runtime format).
- Ruling: the tuning README and log are written by the coordinator after the build (docs follow the code). Out of Scope items get no task.

Global constraints: ESM TypeScript, `strict`, the existing compact style (named constants at the top, `ponytail:` comments for deliberate shortcuts). Fast tests: `npx vitest run <paths>`. Types: `npx tsc --noEmit`. Never add dependencies. Times are in seconds. Note type: `Note { pitch; start; dur; phonemes: string[] }` from `src/types.ts`.

```mermaid
flowchart LR
  SJ[".song.json"] --> SONG["tools/song.ts"] --> MID["songs/*.mid + .lyrics.txt"]
  MID --> CH["choir.allocate"] --> TM["timing.applyLeads"] --> SY["synth.renderVoice (openQuotient)"]
  TM --> UI["ui mouths"]
  PH["phonemes.ts durations"] --> TM
  SY --> MS["tools/measure.ts"] --> REF["band error vs choir_sample_silent_night.wav"]
```


## Task graph

```mermaid
flowchart LR
  T1[durations]
  T2[applyLeads]
  T3[openQuotient]
  T4[wire leads]
  T6[songjson]
  T7[song CLI]
  T8[measure]
  %% taskgraph
  T1 --> T4
  T2 --> T4
  T3 --> T4
```

```mermaid
%% schedule
gantt
  title Predicted schedule (mm:ss)
  dateFormat X
  axisFormat %M:%S
  section lane 1
  T7 song CLI and format doc :t7, 0, 391s
  section lane 2
  T8 measure tool :t8, 0, 352s
  section lane 3
  T1 consonant durations :t1, 0, 176s
  T4 wire leads into synth and UI :t4, 176, 352s
  section lane 4
  T2 applyLeads :t2, 0, 176s
  section lane 5
  T3 openQuotient :t3, 0, 176s
  section lane 6
  T6 songjson :t6, 0, 176s
```

critical path: T1 → T4 (8.8 min) · peak width 6 · predicted build 8.8 min · predicted total ≈ 12.3 min (target ✗ 11.0)

## Sound

**Probe entry:** call=src/timing.applyLeads · call=src/synth.openQuotient

### T1 consonant durations · Complexity 1 (O-1) · Est. context 25k
**Owns:** src/phonemes.ts, tests/phonemes.test.ts, tests/consonants.test.ts
**Components:** 1
**LOC owned:** 40
**Tests:** fast
**Kind:** mechanical
**Model:** haiku
**Est. time:** 1.5 min
**Consumes:** none
**Produces:** PHONEMES[code].dur: number (seconds, per spec §1 table)
**Review Focus:** `test_durations_table`: for each of the 24 consonants, `PHONEMES[c].dur` equals spec §1 ms / 1000 (toBeCloseTo, 6 digits)
**Test code (verbatim):** `test_durations_table` as above; `test_vowels_dur_zero`: every vowel keeps dur 0.
**Steps:** 1 failing test, 2 run: FAIL, 3 replace the FR/ST/OT shared lengths with per-consonant values (the shared constants go away), 4 run the whole fast suite: PASS. Update only the existing assertions that pinned the old shared 0.08/0.07/0.06 lengths.

### T2 applyLeads · Complexity 4 (O-2) · Est. context 30k
**Owns:** src/timing.ts, tests/timing.test.ts
**Components:** 1
**LOC owned:** 90
**Tests:** fast
**Model:** sonnet
**Est. time:** 2.5 min
**Consumes:** none
**Produces:** timing.applyLeads<T extends Note>(notes: T[]): T[]
e.g. applyLeads([{pitch: 60, start: 1, dur: 1, phonemes: ['S','AY']}]) -> [{pitch: 60, start: 0.916, dur: 1.084, phonemes: ['S','AY']}]
e.g. applyLeads([{start: 0.5, dur: 0.5, phonemes: ['AA']}, {start: 1, dur: 1, phonemes: ['B','R','AY','T']}]) -> [{start: 0.5, dur: 0.368}, {start: 0.868, dur: 1.132}] (B 0.068 + R 0.064; other fields kept)
e.g. applyLeads([{start: 0, dur: 1, phonemes: ['AA']}]) -> unchanged
**Review Focus:** `test_keeps_half`: previous note 0.1 s then `S T R IY T` (onset 0.208): previous ends at 0.05 after its start, lead = 0.05; `test_rest_first`: a 0.3 s rest covers a 0.084 onset with no change to the previous note; `test_start_zero`: a first note at start 0 gets no lead (never negative start); `test_extra_fields`: `gain` and other fields pass through; `test_unsorted_input`: output is sorted by start; `test_vowel_on_beat`: `segmentNote` of the shifted `S AY` note puts AY at 1.000 ± 0.001.
**Test code (verbatim):** the e.g. lines plus the Review Focus tests, with lengths taken from `phoneme(c).dur`, never hard-coded.
**Steps:** 1 failing test, 2 run: FAIL, 3 implement, 4 run: PASS
**Notes:** uses the existing `phoneme()`. Onset = consonants before the first vowel. lead = min(onset, room); room = the gap since the previous note's end (or `start` for the first note) plus up to 50% of the previous note's input `dur`. The previous note loses `max(0, lead - gap)`. A note without onset consonants is unchanged.

### T3 openQuotient · Complexity 5 (O-2) · Est. context 38k
**Owns:** src/synth.ts, tests/h1h2.test.ts
**Components:** 1
**LOC owned:** 60
**Tests:** fast
**Model:** sonnet
**Est. time:** 2.5 min
**Consumes:** none
**Produces:** synth.openQuotient(midi: number) -> number · synth.glottalPulse(p: number, oq: number) -> number
e.g. openQuotient(60) -> 0.56 (today's TP + TN, so mid notes are unchanged)
e.g. openQuotient(40) -> openQuotient(48) (clamped below MIDI 48 and above 72)
**Review Focus:** `test_h1h2_drop`: on 1 s of the differentiated `glottalPulse` at 22050 Hz, H1−H2 (DFT magnitudes at f0 and 2·f0, in dB) at MIDI 48 minus at MIDI 72 is in [3, 5]; `test_monotonic`: openQuotient is non-increasing over MIDI 36..84; `test_level_kept`: the settled RMS (0.5–0.9 s) of a 1 s AA note at MIDI 69, reverb and lofi off, is within 1 dB of the value pinned from HEAD before this change; `test_finite`: output finite at MIDI 36 and 84.
**Test code (verbatim):** the named tests above.
**Steps:** 1 write `test_level_kept`, pinning the current value; 2 failing H1−H2 tests; 3 implement: oq is linear in MIDI between the 48 and 72 endpoints, and the rise and fall fractions scale by oq/0.56; 4 run the full fast suite: PASS
**Notes:** choose the endpoint values so `test_h1h2_drop` lands near 4 dB. `renderVoice` uses `openQuotient(note.pitch)` once per note.

### T4 wire leads into synth and UI · Complexity 4 (O-2) · Est. context 40k
**Owns:** src/synth.ts, src/ui.ts, tests/leads.test.ts, tests/musical.test.ts, tests/synth.test.ts, tests/choir-match-2.test.ts
**Components:** 2
**LOC owned:** 60
**Tests:** fast
**Model:** sonnet
**Est. time:** 2.5 min
**Consumes:** timing.applyLeads<T extends Note>(notes: T[]): T[] (T2)
**Produces:** none
**Review Focus:** `test_onset_before_beat`: renderVoice (reverb off, lofi off) of `S AY` at start 1.0 has RMS > 1e-4 in [0.93, 0.99] s; `test_no_artic`: `ARTIC` and `articulate` are gone (grep test of src/synth.ts); `test_ui_same_timing`: the segments the UI builds for a doll equal `applyLeads(notes).flatMap(segmentNote)` (extract a tiny exported helper from ui.ts if needed); the full fast suite still passes, updating only assertions that pinned the old onset-after-start timing or ARTIC.
**Test code (verbatim):** the named tests above.
**Steps:** 1 failing tests, 2 run: FAIL, 3 replace `articulate(shaped)` with `applyLeads(shaped)` and delete ARTIC; in ui.ts build the mouth segments from `applyLeads(notes)`, 4 run the full fast suite and `npx tsc --noEmit`: PASS

## Song format

**Probe entry:** call=tools/songjson.parseSongJson · run=npx tsx tools/song.ts

### T6 songjson · Complexity 4 (O-2) · Est. context 30k
**Owns:** tools/songjson.ts, tests/songjson.test.ts
**Components:** 1
**LOC owned:** 110
**Tests:** fast
**Model:** sonnet
**Est. time:** 2.5 min
**Consumes:** none
**Produces:** songjson.parseSongJson(text: string) -> SongJson · songjson.songJsonToSong(s: SongJson) -> Song · songjson.songJsonLyrics(s: SongJson) -> string
e.g. parseSongJson('{"title":"T","lang":"en","bpm":60,"parts":{"S":{"notes":[[60,1],[0,1],[62,2]],"lyrics":"Hel-lo"}}}') -> {title: 'T', lang: 'en', bpm: 60, parts: {S: {notes: [[60,1],[0,1],[62,2]], lyrics: 'Hel-lo'}}}
e.g. songJsonToSong(that) -> {duration: 4, tracks: [{name: 'Soprano', notes: [{pitch: 60, start: 0, dur: 1, phonemes: []}, {pitch: 62, start: 2, dur: 2, phonemes: []}]}]}
e.g. songJsonLyrics(that) -> '# T\nS: Hel-lo\n'
**Review Focus:** `test_count_mismatch`: S lyrics "a b" on 3 sounding notes throws with message containing `S` and `2 syllables for 3 notes`; `test_hold_counts`: "night _" counts 2; `test_bad_pitch`: 128 throws `S note 1: pitch 128`; `test_bad_beats`: beats 0 throws; `test_unknown_part`: part "X" throws; `test_missing_s`: throws `S part is required`; `test_parts_order`: S A T B map to Soprano Alto Tenor Bass; `test_lyricless_part`: an A part without lyrics is allowed and gets no `A:` line; `test_not_json`: invalid JSON throws an Error naming the file content as not JSON.
**Test code (verbatim):** the e.g. lines and the named tests.
**Steps:** 1 failing test, 2 run: FAIL, 3 implement, 4 run: PASS
**Notes:** `export interface SongJson { title: string; lang: string; bpm: number; parts: Partial<Record<'S'|'A'|'T'|'B', { notes: [number, number][]; lyrics?: string }>> }`. Syllables = lyric tokens split on whitespace and `-`, with `_` counting as one. Beats → seconds at 60/bpm. Rests (midi 0) advance time only.

### T7 song CLI and format doc · Complexity 3 (O-2) · Est. context 35k
**Owns:** tools/song.ts, tests/song-cli.test.ts, tests/fixtures/mini.song.json, docs/song-format.md
**Components:** 2
**LOC owned:** 90
**Tests:** slow
**Model:** sonnet
**Est. time:** 3 min
**Consumes:** songjson.parseSongJson(text: string) -> SongJson (T6) · songjson.songJsonToSong(s: SongJson) -> Song (T6) · songjson.songJsonLyrics(s: SongJson) -> string (T6)
**Produces:** CLI `npx tsx tools/song.ts IN.song.json OUTDIR`
**Review Focus:** `test_cli_writes`: on the fixture (en, S only, 4 notes "All peo-ple that"), OUTDIR gets `mini.mid` and `mini.lyrics.txt`; parseMidi of the .mid gives a Soprano track with 4 notes, each with non-empty phonemes; stdout contains `<option value="mini.mid">`; `test_cli_bad`: a count mismatch exits non-zero with the validation message on stderr and writes nothing.
**Test code (verbatim):** the named tests (spawn tsx, use a temp dir).
**Steps:** 1 failing test, 2 run: FAIL, 3 implement the CLI with the existing applyLyrics, phonemizeWord and writeMidi, run as a main the way tools/phonemize.ts runs as a main, then write docs/song-format.md (format, rules, an LLM prompt saying public domain only and one syllable or `_` per note, and a worked example using the fixture), 4 run: PASS

## Tuning loop

**Probe entry:** run=npx tsx tools/measure.ts

### T8 measure tool · Complexity 5 (O-2) · Est. context 40k
**Owns:** tools/measure.ts, tests/measure.test.ts
**Components:** 2
**LOC owned:** 150
**Tests:** fast
**Model:** sonnet
**Est. time:** 3 min
**Consumes:** none
**Produces:** measure.readWav(bytes: Uint8Array) -> {sampleRate: number; samples: Float32Array} · measure.bandLevels(x: Float32Array, sr: number) -> number[] · measure.bandError(ours: number[], ref: number[]) -> {rms: number; perBand: number[]} · measure.renderMix(song: Song, sr: number) -> Float32Array
e.g. bandError([0, -3], [0, -3]) -> {rms: 0, perBand: [0, 0]}
e.g. bandError([1, -1], [0, 0]) -> {rms: 1, perBand: [1, -1]}
**Review Focus:** `test_sine_band`: a 1 kHz sine at 22050 Hz puts the 1000 Hz band (index 8) highest, at least 15 dB above the 160 and 5000 bands; `test_bands_16`: centres 160…5000 in 1/3 octaves give 16 values whose powers sum to 0 dB; `test_wav_roundtrip`: readWav(encodeWav(x, 22050)) gives the same rate and samples within 1/32768; `test_wav_stereo_float`: a hand-built 2-channel float32 WAV is mixed to mono; `test_wav_bad`: a non-RIFF buffer throws; `test_mix_matches_ui`: renderMix of a 1-note song equals the sum of renderVoice × MASTER_GAIN with the UI's options (lofi on, voice = doll index, duration + REVERB_T60).
**Test code (verbatim):** the e.g. lines and the named tests.
**Steps:** 1 failing test, 2 run: FAIL, 3 implement; the CLI (`npx tsx tools/measure.ts [mid] [ref]`, defaults songs/silent-night.mid and choir_sample_silent_night.wav) prints JSON {ours, ref, rms, err2k, above5k, peak}, 4 run: PASS
**Notes:** uses the existing allocate, DOLLS, renderVoice, REVERB_T60, MASTER_GAIN and encodeWav. Band levels are dB relative to their summed power, via FFT power spectra averaged over 4096-sample Hann frames. The method follows `docs/features/choir-reference-match.md`. Read src/ui.ts for the exact mix options.

## Review Focus

- Sound (library, numeric/state): note overlap after shifting, negative start, NaN at extreme pitches, mouth/audio desync. These are in T2–T4.
- Song format (file I/O + parser, encoding/file/deep): non-ASCII lyrics (ä, ö, å), CRLF, malformed JSON, path names with spaces. Add `test_unicode_lyrics` to T6: "Stil-le Nacht" with `lang: de` round-trips its lyrics unchanged.
- Measure (data pipeline, numeric/encoding): odd WAV headers (extra chunks before `data`), 24-bit PCM (throw a clear error), silence (no -Infinity in JSON). Add `test_silence_finite` to T8.

## Self-review

Acceptance Criteria coverage: §1 T1, §2 T2+T4, §3 T3, §4 T6+T7, §5 T8 (README and log by the coordinator, per the ruling), All: final suite and A/B renders by the coordinator. No two concurrent tasks share a file: T3 and T4 both own synth.ts, so the edge T3→T4 orders them.
