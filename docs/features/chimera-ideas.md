# Feature: Ideas from Chimera

> **Status**: In progress
> **Date**: 2026-12-12
> **Branch**: `superlite/chimera-ideas`
> **Source**: [jamesondh/chimera-vocal-synth](https://github.com/jamesondh/chimera-vocal-synth) (MIT), read 2026-12-12; A/B render of the Silent Night soprano line in both engines

## Goal

Chimera is a physically modelled voice. The user's verdict from an A/B listen: its consonants and some of its vowels are better than ours, but it is too breathy and human. Octavox stays robotic, an early speech-chip voice. We borrow three measured ideas, not the engine. We also add two tools so songs and sound changes can be made with an assistant's help: a song file an LLM can write, and a measured tuning loop.

Nothing from Chimera is copied verbatim. The numbers below are published values (Klatt 1979 durations) or measurements Chimera documents.

## Acceptance Criteria

### 1. Per-consonant lengths
- [ ] Each consonant has its own length: Klatt's inherent duration (via Chimera's `durations.rs`) × 0.8, Chimera's factor for sung consonants. In ms: S 84, Z 60, SH 84, ZH 56, F 80, V 48, TH 72, DH 40, HH 64, CH 100, JH 80, P 68, B 68, T 60, D 60, K 64, G 64, M 56, N 48, NG 76, L 64, R 64, W 64, Y 64.
- [ ] Test: every consonant's `dur` in `PHONEMES` equals the table above.
- [ ] `segmentNote`'s 50% cap on consonants is unchanged.

### 2. The vowel lands on the beat
- [ ] A note's onset consonants (those before its first vowel) are sung *before* the note's start, so the vowel starts on it. They take their time from the rest before the note, then from the end of the previous note in the same voice. The previous note keeps at least half its length; whatever doesn't fit is sung after the start, as now.
- [ ] The extra 40 ms detach before consonant-onset notes (`ARTIC`) is removed: the consonant now fills that time.
- [ ] Coda consonants (after the vowel) stay at the end of their note.
- [ ] The UI's mouths use the same shifted timing as the audio.
- [ ] Tests: `S AY` at start 1.0 after a rest: the AY segment starts at 1.000 ± 0.001 s. `B R AY T` right after a 0.5 s note: the vowel starts on the beat and the previous note now ends at 1.0 − (B + R) s. After a 0.1 s note, the borrowed time stops at 0.05 s and the rest of the onset is sung after the start.

### 3. Fundamental level follows pitch (H1−H2)
- [ ] The glottal pulse's open phase shrinks as the pitch rises, so the first harmonic gets weaker relative to the second (H1−H2) on high notes. In a real singer, measured by Chimera on the Children's Song Dataset, H1−H2 falls by about 4 dB from her low notes (≤ C4) to her high ones (≥ G4).
- [ ] Test: on the glottal source alone, H1−H2 at MIDI 48 minus H1−H2 at MIDI 72 is between 3 and 5 dB.
- [ ] Test: the settled vowel RMS of an AA note at A4 changes by less than 1 dB (the voice AGC keeps the level).

### 4. Song file for assistants (`.song.json`)
- [ ] A JSON song format modelled on Chimera's `render notes` input: `{title, lang, bpm, parts: {S, A?, T?, B?}}`. Each part is `{notes: [[midi, beats], …], lyrics}`. Midi 0 is a rest. The lyrics use the `songs/*.lyrics.txt` syntax (hyphens split syllables, `_` holds the syllable onto the next note). Only `S` is required, and parts without lyrics follow the soprano, as now.
- [ ] `tools/song.ts IN.song.json OUTDIR` writes `<name>.mid` (phonemized, ready to play) and `<name>.lyrics.txt`, and prints the `<option>` line for `index.html`.
- [ ] Validation names the part and the counts: a syllable count that differs from the sounding-note count, a pitch outside 0–127, beats ≤ 0, an unknown part name, or a missing `S`.
- [ ] `docs/song-format.md`: the format, plus a prompt to paste into an LLM ("write a .song.json for <song>, public domain only"). Includes one worked example.

### 5. Measured tuning loop
- [ ] `tools/measure.ts [song.mid] [ref.wav]` renders the 8-voice mix the way the UI does (ensemble offsets, lofi, master gain). It prints JSON with: 1/3-octave band levels 160–5000 Hz relative to the overall level, for ours and the reference; the RMS band error; the 2 kHz band error; the share of energy above 5.5 kHz; and the peak. The defaults are `songs/silent-night.mid` and `choir_sample_silent_night.wav`.
- [ ] `docs/tuning/README.md`: the rules (one hypothesis per experiment, re-measure the baseline first, keep a change only if the RMS band error doesn't rise by more than 0.1 dB and the suite passes, leave A/B WAVs, the user listens before merge). `docs/tuning/log.md` gets this feature's before/after numbers as its first entry.
- [ ] This clears the debt item "Analysis scripts only in session scratchpad".

### All
- [ ] The full suite and `tsc --noEmit` pass.
- [ ] Old and new renders of Silent Night, plus the soprano line, are left for an A/B listen.

## Out of Scope
- Using Chimera's engine (CLI or wasm), or adding Rust to the stack.
- Vibrato changes: ours (6 Hz, up to 40 cents) already matches Chimera's singer (6.1 Hz, 39 cents). Her skipping vibrato on some notes is too human for us.
- Breathiness, jitter or anything that makes the voice more human.
- Vowel formant changes. These come afterwards as the first tuning-loop experiment: measure Chimera's F1/F2 against ours and change only vowels that differ a lot, with A/B clips.
- Editing `index.html` automatically, and a web UI for loading `.song.json`.
- Melisma beyond the existing `_` hold.
