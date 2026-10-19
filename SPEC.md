# Project: Octavox

> **Status**: Planning
> **Started**: 2026-10-19
> **Last Updated**: 2026-10-19

## Vision

A local web player in which eight ASCII characters sing choral songs with vintage formant speech-synthesis voices, harmonizing in parts, in the spirit of teenage engineering's *choir*. It's a personal, open-source project: the sound and the songs matter most, and none of the physical behaviour of the dolls is cloned.

**Reference sound**: Plogue chipspeech's "Dee Klatt" (DECtalk) and "Bert Gotrax" (Votrax) voices. The target is "recognizably Choir-like" when compared by ear against TE's videos, not a bit-exact match.

## Technology Stack

| Component | Choice | Justification |
|-----------|--------|---------------|
| Language | TypeScript | Browser target. Typed because the code is open source and the DSP math benefits from types. Runs locally only, so it stays lean: no deployment, no CI. |
| Framework | None (vanilla DOM) | The UI is 8 `<pre>` elements and a few buttons. A framework would add a dependency without adding anything. |
| Audio | Web Audio API, built in | DSP renders into `Float32Array`s using pure TS. Playback uses `AudioBufferSourceNode`s with one `GainNode` per doll. |
| Database | None | Songs are static `.mid` files. |
| Dev server / build | Vite | Standard, needs no configuration, serves TS directly. |
| Testing | Vitest | Pairs with Vite and runs the pure DSP in Node. |
| Lint/Format | `tsc --noEmit` (strict) | Type checking is the lint. Add more only if it proves necessary. |
| Infra | None | Runs locally (`npx vite`). |
| Offline tools | espeak-ng (CLI, separate process) | Text to phonemes for lyrics. GPL-3.0: run as an external program, never linked or bundled. |

**Stack is locked.** Language and major framework cannot change without:
1. Updating this section
2. Explicit user confirmation

## Architecture

The whole song is **rendered ahead of time** in pure TS, one buffer per doll, and then played back. Nothing is synthesized in real time.

```
songs/*.mid ──► midi.ts (SMF parser: notes + lyric meta events = phoneme strings)
                   │
                   ▼
              choir.ts (8 dolls, ranges, SATB → 8 allocation, octave-fold into range)
                   │  per-doll note list [{pitch, start, dur, phonemes}]
                   ▼
              synth.ts (formant voice: glottal source + noise → cascade resonators
                        → phoneme transitions → vibrato → lo-fi stage)
                   │  8 × Float32Array @ 22050 Hz
          ┌────────┴─────────┐
          ▼                  ▼
   ui.ts playback       wav.ts mixdown → downloadable .wav
   (8 BufferSources →
    8 GainNodes = mute/solo;
    mouths driven from the note list + AudioContext.currentTime)
```

- **Why pre-render instead of AudioWorklet**: mute and solo become just gain changes, WAV export is a sum of buffers, mouth sync reads the same note list, and there's no real-time code that can drop out. `ponytail:` the limit is memory and render time. At 22050 Hz, 3 minutes × 8 voices × 4 bytes is about 127 MB, and it renders before playback starts. If render time exceeds about 5 s, move rendering to a Web Worker. Use an AudioWorklet only if live MIDI input is ever added.
- **Formant voice (Klatt-style, simplified)**:
  - The source is a glottal pulse train at the note's pitch, plus a noise source for fricatives and aspiration.
  - The filter is 4 cascaded two-pole resonators (F1–F4, each with a bandwidth).
  - **Phoneme timing within a note**: leading consonants take fixed durations (about 40–80 ms each) starting at note-on. The vowel holds through the note. Trailing consonants finish at note-off. Formant values interpolate between phonemes over about 30 ms.
  - Vibrato is about 5.5 Hz and ±30 cents, fading in after 200 ms.
  - The lo-fi stage (bit depth and sample-rate reduction) is optional and on by default for the chip-speech grit.
- **Phoneme set**: an ARPABET-style ASCII subset, plus the extra vowels German and Swedish need (e.g. `Y`, `OE`, `UE`). It is defined once in `phonemes.ts` as a table of {formants, bandwidths, voicing amplitude, noise amplitude, duration, mouth glyph}.
- **Lyrics in MIDI**: each note's syllable is a lyric meta event (`FF 05`) containing space-separated phonemes, e.g. `S AY` then `L AH N T`. A note with no lyric sings the default vowel `AA`.
- **Voice allocation (SATB → 8)**:

  | Part | Dolls |
  |------|-------|
  | Soprano | Tinsel, Clementine |
  | Alto | Wren, Juniper |
  | Tenor | Quill, Marguerite |
  | Bass | Boulder, Fennimore |

  A note outside a doll's range is shifted by octaves until it fits. Every range spans at least 1.5 octaves, so this always succeeds.

## The Ensemble

The ranges are Choir's eight voice ranges, which are facts. The names and designs are original. In the art below, `o o` is the eye slot (it becomes `- -` when muted) and `M` is the mouth slot, which shows the glyph for the current phoneme.

| Doll | Voice | Range | Look |
|------|-------|-------|------|
| **Boulder** | Bass | E2–C4 | wide, square, low-set |
| **Fennimore** | Baritone | G2–D#4 | top hat, monocle |
| **Quill** | Tenor | B2–G4 | spiky quill hair |
| **Marguerite** | Contralto | E3–C5 | big double bun |
| **Juniper** | Alto | F#3–D5 | pine-tree hat |
| **Wren** | Mezzo-soprano | A3–F5 | tufted crest, wing arms |
| **Clementine** | Mezzo-soprano | B3–G5 | round, leaf on top |
| **Tinsel** | Soprano | C#4–A5 | tiny, star antenna |

Draft art, to be refined during implementation:

```
 Boulder    Fennimore   Quill     Marguerite  Juniper    Wren      Clementine  Tinsel
 _______      ___       \|/|/       @   @       /\        ~v~         ,@         *
|  o o  |    _|_|_     ( o o )    ( o o )      /__\     ( o o )     .--.         |
|   M   |    (o o)      ( M )      ( M )      ( o o )   <( M )>    ( o o )    ( o o )
|_______|     (M)        /|\      /|   |\      ( M )      / \       ( M )      ( M )
 /|   |\     /| |\       / \       /   \        /|\                  ||         /\
```

**Mouth glyphs**: `O` for open vowels (AA, AO, AH), `o` for rounded vowels (UW, OW, Y, UE), `-` for spread vowels (IY, EH, IH), `=` for consonants, `.` for a doll that's on but silent at this moment, and blank for a doll that's muted.

## Project Structure

```
octavox/
├── SPEC.md, PROJECT-LOG.md, .gitignore
├── index.html            # song picker, play/pause, render-WAV button, doll grid
├── src/
│   ├── main.ts           # wiring
│   ├── midi.ts           # SMF parser (notes, tempo, lyric meta events)
│   ├── choir.ts          # dolls, ranges, SATB→8 allocation, octave folding
│   ├── phonemes.ts       # phoneme table (formants, durations, mouth glyphs)
│   ├── synth.ts          # formant voice: note list → Float32Array (pure, no Web Audio)
│   ├── wav.ts            # mixdown + WAV encoding
│   └── ui.ts             # ASCII dolls, mute/solo, playback, mouth animation
├── tests/                # *.test.ts (Vitest, Node)
├── songs/                # public-domain .mid files with phoneme lyrics
├── tools/phonemize.ts    # offline: lyrics text + MIDI → MIDI with phoneme lyric events (calls espeak-ng)
└── docs/firmware-research-brief.md
```

The MIDI parser is written by hand. The subset needed (format 0/1, note on/off, tempo, lyric) is about 150 lines and gets tested. Add a library only if that subset turns out not to be enough (that counts as an Ask First).

## Development Conventions

- **Test command**: `npx vitest run`
- **Type check**: `npx tsc --noEmit`
- **Run locally**: `npx vite`, then open the printed localhost URL
- **Build**: not needed (local use only)
- **Phonemize a song**: `npx tsx tools/phonemize.ts songs/in.mid lyrics.txt --lang de > songs/out.mid`
- **Branch naming**: `feature/*`, `fix/*`
- **Commit format**: conventional commits (`feat:`, `fix:`, `docs:`, `test:`)

### Testing strategy

All DSP is pure functions over `Float32Array`. Nothing reaches into Web Audio, so everything below runs in Node:

| Test | Assertion |
|------|-----------|
| Pitch | Rendering A4 with `AA` gives a measured f0 (autocorrelation) of 440 Hz ± 1% |
| Formants | Rendering a sustained `AA`, `IY`, `UW` puts spectral peaks within ±10% of their F1/F2 table values |
| MIDI parsing | A fixture `.mid` gives the expected notes, ticks→seconds, tracks, and lyric strings |
| Allocation | A 4-track SATB fixture yields 8 doll note lists: each part split into two voices (the line plus a chord tone, `docs/features/eight-part.md`), 8-track MIDIs one per doll, every note inside its doll's range |
| Mute | A muted doll's buffer is all zeros, or its gain is 0 in the mix |
| Mouths | Every phoneme in the table maps to a glyph, and an unknown phoneme falls back to `AA` |
| WAV | The encoded header is valid, and the sample count equals the mixdown length |
| Phonemize | The syllable splitter gives one vowel nucleus per note, with consonants between vowels assigned by maximal onset |

**By ear only (manual, not automated)**: A/B the rendered Silent Night WAV against a TE Choir video clip and judge it "same family".

## Boundaries

### ✅ Always
- Run `npx vitest run` after every file change and show the raw output
- Keep DSP free of Web Audio (pure TS) so it stays testable in Node

### ⚠️ Ask First
- Adding any npm dependency beyond `vite`, `vitest`, `typescript`, `tsx`
- Installing system packages (`espeak-ng`, `binwalk`, Ghidra: none are installed yet)
- Switching from pre-render to AudioWorklet

### 🚫 Never
- Commit firmware files (`*.tfw`), firmware dumps, or anything extracted from them. Only written findings go in.
- Use TE's doll names, origins, artwork, or branding
- Try to decrypt or get around protection on the firmware. If it's encrypted, stop (see the brief).
- Link or bundle espeak-ng into the app (GPL-3.0). It stays an external CLI.
- Change the language or stack without updating this file and confirming with the user

## Current Phase

**Phase**: 1 — Singing player (v1)
**Goal**: Three songs sung end to end with phoneme lyrics by 8 distinct ASCII dolls, with mute/solo and WAV export.
**Done when**:
- [ ] **Silent Night** (EN), **O Tannenbaum** (DE), and **Helan går** (SV) play start to finish with phoneme lyrics
- [ ] 8 visually distinct ASCII dolls, with the names and ranges above and SATB doubled per the allocation table
- [ ] Each mouth follows its current phoneme, and the current syllable shows under each doll
- [ ] Click mutes, shift-click solos, and play/pause works
- [ ] "Render WAV" downloads a mixdown
- [ ] `npx vitest run` passes every test in the testing table (raw output shown)
- [ ] Manual A/B: the Silent Night WAV is judged "Choir-like" against a TE video clip
- [ ] `docs/firmware-research-brief.md` has findings for all 3 questions (even if the answer is "encrypted, stopped")

**Out of scope for Phase 1** (candidates for Phase 2+): the full 20–26 song repertoire, true 8-part arrangements, live MIDI or Bluetooth input, a generative counterpoint engine, cartoon or SVG skins, plain-text lyrics in the player, physical behaviours (tap, tilt, dolls finding each other), and any hosting or deployment.

## Assumptions

| # | Assumption | Must be true | Invalidated by |
|---|---|---|---|
| A1 | Choir's sound is close to formant synthesis | chipspeech-style output reads as "Choir-like" | A/B fails after tuning, or the firmware shows sample playback |
| A2 | CPDL has usable SATB MIDI for the 3 songs | Files exist and parse | Missing or broken files mean entering the notes by hand (slower, not fatal) |
| A3 | Rough phonemes are heard as words with vocoder-style voices | Familiar lyrics are recognizable | Mushy output, so transitions need more work |
| A4 | espeak-ng handles SV, DE, and Latin well enough | Light manual fixes only | Heavy correction needed for every song |
| A5 | Pre-rendering 8 voices is fast enough | Under about 5 s for a 3-minute song | Slower, so render in a Web Worker |
| A6 | ~~`.tfw` files are not encrypted~~ **Invalidated 2026-10-19**: encrypted payload, research stopped (see brief) | — | — |
| A7 | Local, personal, open source, no TE assets or names | Repo stays clean | Any extracted file committed |

## Decision Log

| Date | Decision | Rationale | Alternatives considered |
|------|----------|-----------|------------------------|
| 2026-10-19 | Formant synthesis (Klatt-style) plus an optional lo-fi stage | Matches the chipspeech reference, gives direct control of pitch and vowel, needs no assets | LPC (needs encoded speech, pitch is awkward), neural (too human), firmware samples (unknown, legally off-limits) |
| 2026-10-19 | Songs are SMF MIDI, one track per part, from public-domain sources (CPDL) | Universal format, no TE files needed | Extracting from firmware, a custom format |
| 2026-10-19 | SATB doubled across 8 dolls in v1 | 22 songs can be reached soon; 8-part arrangements come later | Writing 8-part arrangements first |
| 2026-10-19 | 8 parts: auto-split of SATB plus 8-track MIDI support | Every song gets 8 lines, including found 4-part MIDIs | Hand-written 8-part arrangements only |
| 2026-10-19 | Phoneme strings in MIDI lyric events, with espeak-ng run offline | Keeps language handling out of the synth; all languages work on day one; avoids GPL linking | Plain-text lyrics with a built-in phonemizer |
| 2026-10-19 | Web player only, run locally | No install, no WSL audio trouble, Web Audio covers everything needed | VST/CLAP plugin, native Rust app |
| 2026-10-19 | Pre-render whole songs instead of synthesizing with an AudioWorklet | Mute/solo is a gain change, WAV export is trivial, no dropouts | AudioWorklet (only needed for live input) |
| 2026-10-19 | Vanilla TS + Vite + Vitest, hand-written MIDI parser | Lean, local, the required MIDI subset is small | React, `@tonejs/midi` |
| 2026-10-19 | Original names and designs, Choir's ranges | Ranges are facts; names and branding belong to TE | Reusing TE's names |
| 2026-10-19 | Firmware research is time-boxed, stops at encryption, keeps nothing in the repo | Optional extra research; avoids DMCA §1201 risk | Full reverse engineering as a goal in itself |
| 2026-10-19 | Song licences no longer limited to public domain / CC; CPDL editions allowed | Personal project, not distributed (user) | Public domain or CC only |
| 2026-10-19 | English phonemes from CMUdict (vendored, BSD-2), espeak-ng en-us fallback; American accent | Fixes 37% wrong sung phonemes from the en-gb espeak path; same ARPABET codes as the synth | espeak-only, neural G2P |
