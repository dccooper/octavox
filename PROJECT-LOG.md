# PROJECT-LOG: Octavox

## Phase History

### Current Phase

**Phase 3 — Play any MIDI** (not started; on hold until the user says go)
- Goal: open or drag in any `.mid`, even non-choral, and have the 8 dolls sing it.
- Choices already made (2026-10-19): file picker plus drag-and-drop; per-doll syllable pickers; auto voicing (drop drums, top note to the soprano dolls, bass at the bottom, chord tones in between).
- Next step: feature spec in `docs/features/`, then TDD.

---

### Completed Phases

**Phase 2 — Repertoire, sound and pronunciation** (completed 2026-10-19, `35cd089`)
- Goal: get from a 3-song proof to a library that sounds like Choir and sings the right words.
- Delivered: 44 songs (Mutopia hymns and carols, 13 Dido and Aeneas choruses from CPDL); crisp consonants; a reference-fitted sound chain; 8-part auto-split; musical phrasing; CMUdict pronunciation; the Silent Night timing fix. 423 tests.
- Feature docs: `docs/features/` (crisp-consonants, choir-reference-match, eight-part, song-library, musical-singing, opera-choruses, cmudict).
- Slipped scope: British / soft-R accent; Handel and Wagner scores (see debt).

**Phase 1 — Singing player** (completed 2026-10-19, `7d8eb73`)
- Goal: 3 songs (EN/DE/SV) sung by 8 ASCII dolls, with mute/solo and WAV export.
- Delivered: all of it, built by a parallel-agent plan (`docs/plans/2026-10-19-singing-player.*`). 114 tests.
- Side quest: firmware research stopped at encryption (`docs/firmware-research-brief.md`).

---

## Decision Log

*Architecture decisions are in SPEC.md. These are the operational ones.*

| Date | Feature/Context | Decision | Rationale | Future Impact |
|------|----------------|----------|-----------|---------------|
| 2026-10-19 | Firmware | Stopped at the encrypted payload; nothing extracted kept | DMCA §1201; the payload is a reused-keystream cipher | Choir's internals stay unknown; the ear and the reference WAV are the only targets |
| 2026-10-19 | Sound | Fit the sound chain to the user's Choir recording by measurement (band levels, level spread, grid search) | Ear-only tuning went back and forth (consonants too loud, then too quiet) | Re-fit if the chain changes; the analysis scripts weren't kept |
| 2026-10-19 | Songs | Import from Mutopia, then CPDL via the Internet Archive | Mutopia has clean SATB MIDIs with lyrics; cpdl.org blocks scripted access | Mutopia's homophonic SATB is mostly used up; new songs need full-score handling |
| 2026-10-19 | Lyrics | Lyrics live in `songs/*.lyrics.txt`; the MIDI is rebuilt from them | Words could be fixed without touching the MIDI | `songs/` is the source of truth; edit there, never in a scratch copy |
| 2026-10-19 | Lyrics | Parts without their own words follow the soprano | Most sources carry words only on the top line | Any lower-part bug looks like a lyric bug (see Silent Night) |
| 2026-10-19 | Pronunciation | CMUdict first, espeak en-us fallback, small SUNG override table | 37% of English tokens were wrong; now 99% come from the dictionary | Archaic words need overrides; add them to SUNG, not the dictionary |
| 2026-10-19 | Licences | CPDL editions allowed | Personal project (user) | Re-check every song's licence before ever distributing |
| 2026-12-12 | Timing round 1 | Reported timing bugs were word problems (shifted holds, wrong vowels), fixed per song plus library-wide lyric tests; chorale fermatas held +1 beat | The engine's timing was right; the lyric files and pronunciations were not | New lyric files must pass the count, leading-hold and hold-after-rest tests |
| 2026-12-12 | Barbershop | 8 standards voiced by `tools/barbershop.ts` from CC0 lead-sheet chords (Public Domain Song Anthology), not from printed arrangements | Free barbershop arrangements are copyrighted or on CPDL; the anthology's 348 lead sheets are CC0 MusicXML | More barbershop (and other lead-sheet songs) are one command each; voicing rules live in docs/features/barbershop.md |

---

## Lessons Learned

### Bugs Worth Remembering

- **Words a note ahead of the tune** (2026-10-19): one missing `_` hold in a lyrics file shifts every later syllable by a note. Fix the lyric line, not the code. Watch for this whenever the user says words "get ahead" or "drift" late in a song.
- **Lower parts singing "Sigh … night"** (2026-10-19): a tenor note held under two soprano syllables only got the first one. Held lower notes now split at each new soprano syllable. A test once *expected* the bug; read old expectations critically when a user reports something sounds wrong.
- **Wrong English vowels everywhere** (2026-10-19): espeak `en` is British; `a`→AA, dropped R in "fair", `ɒ`→AO, emphatic "a" in isolation. In en-us, `ᵻ` was silently dropped and the flap `ɾ` became R ("byoo-ree"). Unknown IPA symbols must not vanish silently.
- **Word ends lost on import** (2026-10-19): the MIDI parser trims the trailing space that marks a word end in lyric events. Read raw lyric events when word boundaries matter.
- **Split-word typos** (2026-10-19): sources write "Emman uel", "Isra el", "bannish", "of of". Count syllables per part against notes; a mismatch of one is nearly always a source typo.
- **Chords inside one part** (2026-10-19): only one note per start time keeps its lyric through MIDI, so the import keeps the top note.
- **Opera full scores** (2026-10-19): the chorus is spread over named tracks among instruments and soloists, and starts after a long solo. Take tracks named exactly Soprano/Alto/Tenor/Bass and trim leading silence.

- **Stale fit baselines** (2026-10-20): the 2.3 dB band error in `choir-reference-match.md` no longer reproduced (HEAD measured 2.88 dB), because later features (phrasing, ensemble) had moved the sound. Re-measure the baseline before every fit; never trust a number from an old doc.

### Patterns That Worked

- **Measure against a reference before tuning by ear.** Spectrogram plus band levels got the band error from ~6 dB to 2.3 dB in a few rounds. Ear rounds alone flip-flopped.
- **Corpus-wide checks before and after a pipeline change.** Comparing all 3,540 English tokens against CMUdict gave the 37% number, found the causes, and proved the fix (99%). Byte-identical rebuilds of untouched songs proved nothing else moved.
- **Renders for the user to A/B.** The user's ear catches what tests can't ("sounds right, phonemes wrong", "words get ahead"). Always leave old/new WAVs for a listen before merging a sound change.
- **Wayback Machine for blocked sites.** `web.archive.org/cdx/search/cdx?url=…/*` lists files; `web.archive.org/web/<ts>id_/<url>` fetches the raw bytes. Rate-limited: retry in the background with sleeps.
- **Gate tests registered conditionally, not skipped.** The homophony gate only runs for songs without their own A/T/B words, so no test shows as bypassed.
- **Research subagents by track, synthesised centrally** (2026-10-20): five parallel agents (Haiku for plain fetching, Sonnet for judgment) turned up the teardown, the CC tables and the video measurements in ~10 minutes. One owner's GitHub notes (Choirama) beat all the official sources.
- **Small, direct user questions with a recommended option** settled every scope choice in one round.

### Things to Avoid

- **Don't guess a phoneme engine from espeak alone for English.** It has no singing register and defaults to British.
- **Don't trust a source file's structure.** Some Handel files have no word-end markers; one Wagner file has no names or words; one Purcell file holds the solo in the alto track. Screen before importing.
- **Don't edit lyrics in the scratchpad copy.** The build script copies from `lyr/`; `songs/` must be copied there first or edits are lost.
- **Don't chase the last few dB of a fit** at the cost of clarity (25% glide depth fitted better but flattened the words).

---

## Technical Debt Tracker

| Item | Why deferred | Risk if left unaddressed | Suggested phase to address |
|------|-------------|--------------------------|---------------------------|
| Play any MIDI | Waited for the Silent Night fix | None; it's the next feature | Phase 3 |
| British / soft-R accent | User chose American first | Low; matter of taste | When asked |
| 2 kHz band ~4.5 dB high vs reference | Comes from front-vowel F2s; not fitted | Slightly bright vowels | Next sound pass |
| "Round yon Vir-gin" hold placement | Unclear from the source | One misplaced syllable | If the user hears it |
| "In our deep vaulted cell" keeps the source's "In a deep" and "ed cell" echo | Source wording | Cosmetic | When asked |
| Handel files (no word ends), Wagner (no words), Come Away Fellow Sailors (solo in alto) | Need manual lyric work | Fewer opera songs | Phase 3+ |
| Melisma placement unverified by ear for hymns | No slurs in the files | Odd syllable stretching | As heard |
| Analysis scripts (reference fit, G2P comparison) only in session scratchpad | Kept out of the repo by design | Re-fitting needs them rebuilt | If the sound chain changes |
| Old merged branches still exist | Deleting is Ask First | Clutter only | Any time, with approval |
