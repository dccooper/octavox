# Feature: LLM-assisted song import (MusicXML, ABC)

**Goal:** add choral and operatic pieces (opera choruses, ensembles, madrigals, lieder) from score files, with Claude Code
as the LLM step: a converter does the mechanical parse, and the LLM picks and reduces parts, fixes phonemes and writes the `.song.json`.

User decisions (2026-12-12): sources MusicXML and ABC; the LLM runs inside Claude Code (no API key); new languages use
espeak-ng, with LLM-written phoneme overrides for the words espeak gets wrong.

## Flow
1. `npx tsx tools/lines.ts IN.musicxml|IN.mxl|IN.abc` prints an inventory: every vocal line (part/voice) with
   name, range, note count, syllable count and the first words.
2. The LLM chooses S/A/T/B lines (and transposition), then runs
   `npx tsx tools/lines.ts IN --map S=<id>,A=<id>,T=<id>,B=<id> [--transpose N] [--lang L] > OUT.song.json`.
3. The LLM reviews espeak output for odd words and adds `"phonemes": {"word": "CODES ..."}` to the `.song.json`.
4. Existing `tools/song.ts` converts to `.mid` + `.lyrics.txt`; the LLM adds the `<option>` and a `songs/SOURCES.md` row.

## Acceptance criteria
1. **MusicXML** (`.musicxml`, `.xml`, `.mxl`): one line per (part, voice). Pitches include `<alter>`. Durations are in beats
   (`duration / divisions`). Tied notes merge, chords keep the top note, rests are `[0, beats]`, and `<backup>`/`<forward>` are handled.
   Lyrics come from `<lyric number="1">`: `begin`/`middle` give `syl-`, `end`/`single` end the word, and sounding notes without a lyric give `_`.
   Tempo is the first `<sound tempo>`, default 100. Title comes from `<work-title>` or `<movement-title>`.
2. **ABC**: `X: T: C: M: L: Q: K:`, `V:` voices, notes with `^ _ =` accidentals (bar-scoped and following the key),
   octave marks `' ,`, lengths (`2`, `/2`, `/`, `3/2`), rests `z`, ties `-`, chords `[...]` (top note), broken rhythm `> <`,
   and `w:` lyrics (`-` splits syllables, `_` holds, `*` skips a note, `~` joins words, `|` is ignored).
3. **Both:** every line's lyrics count equals its sounding notes (the `.song.json` rule). A line without words gives `lyrics: ""`.
4. **lines.ts:** with no `--map` it prints the inventory. With `--map` it prints a valid `.song.json`; `parseSongJson`
   accepts it, and parts are trimmed to a common start. An unknown line id is an error: `unknown line P9/1`.
5. **Overrides:** an optional `phonemes` object in `.song.json` maps a word (case-insensitive) to space-separated phoneme
   codes, which replace espeak/CMUdict for that word. Unknown codes are an error: `phonemes["kyrie"]: unknown code QQ`.
6. `docs/song-import.md` gives the step-by-step workflow plus licence rules (public domain or CC BY/CC0 only, recorded in
   `songs/SOURCES.md`), and `.claude/commands/add-song.md` runs it as `/add-song <file or URL>`.

## Out of scope
Tempo changes inside a piece, multiple lyric verses, MIDI+lyrics alignment, a browser import UI, calling an LLM API.
