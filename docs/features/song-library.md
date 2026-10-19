# Feature: Song library (about 20 songs)

> **Status**: Complete pending listen (2026-10-19)
> **Branch**: `feature/song-library`

## Goal

Grow the repertoire from 3 to about 24 songs. Each song uses a real 4-part (SATB) setting from a freely licensed source and is sung with words.

## Decisions (user, 2026-10-19)

- **Source and license.** Only free licenses: public domain or Creative Commons, from Mutopia (mutopiaproject.org). CPDL blocks automated access. The code is released under MIT. Each song keeps its own license, recorded in `songs/SOURCES.md`.
- **Words are required.** I supply public-domain texts, first verse only. A song whose inner parts can't carry the words is dropped.
- **The song list.** The 22 songs proposed in chat. The Hallelujah Chorus was dropped as too long, with an orchestra part. Mutopia's Stille Nacht (Gruber's own harmony, English words) replaces the self-written Silent Night. O Tannenbaum and Helan går stay.

## Acceptance Criteria

- [x] **`tools/import.ts`** turns a Mutopia MIDI into 4 tracks named Soprano, Alto, Tenor, Bass (`toSatb`, tested in `tests/import.test.ts`):
  - With 4 single-voice tracks, it orders them by mean pitch, highest first.
  - With 2 tracks of two voices each, it splits each track by pitch:
    - Two notes starting together: the higher goes to the upper voice, the lower to the lower voice.
    - A single note while one voice is still holding: it goes to the free voice.
    - A single note when both voices are free: both get it (a unison).
    - More than 2 notes together: the highest and lowest are kept.
- [x] **Lyrics follow the soprano** (`tools/phonemize.ts`). Parts with no lyrics line take the syllable of the soprano note sounding at each of their note starts.
  - A second note within the same soprano note continues the previous vowel (a melisma).
  - Existing 4-line lyric files are unchanged.
- [x] **Phonemize warns** when a lyrics line has fewer syllables than its part has notes, as it already does for more.
- [x] **Every song** in `songs/` passes `tests/songs.test.ts`. The test now scans every `.mid` in the folder:
  - 4 parts;
  - at least 90% of notes have lyrics, in every part;
  - only known phoneme codes;
  - the soprano range check;
  - an entry in `songs/SOURCES.md` and in the `index.html` song list.
- [x] **Homophony gate** (revised during the build). Each part must re-articulate at least 75% of the soprano's note starts, and at least 70% of its own note starts must coincide with a soprano note start. The original single rule (80% of a part's starts on soprano starts) wrongly rejected Bach-style chorales, whose passing notes are melismas on the same syllable. Imitative pieces below the gate are dropped and listed in SOURCES.md.
- [x] **A MIT `LICENSE`** file is added.
- [x] At least 20 songs, each rendered once; the renders are spot-checked.

## Out of Scope

- Verses after the first; repeats beyond what the MIDI contains.
- Per-part lyrics for imitative counterpoint.
- Changing tempo.
- CPDL, opera choruses.

## Implementation Notes

- The final list has 20 songs: 18 from Mutopia, plus O Tannenbaum and Helan går.
  - Dropped as imitative: Come Again, If Ye Love Me, Joy to the World (Antioch) and El Grillo.
  - Il est de bonne heure né was dropped because its MIDI writes out repeats its text doesn't have (90 notes, 62 syllables). Old Hundredth replaced it.
  - The Hallelujah Chorus was cut before the build.
- Silent Night is now Gruber's own harmony (Mutopia), with the English text. The Choir reference match was tuned against the old self-written setting. The voice settings don't depend on the song, but A/B numbers measured against the old file aren't comparable.
- Heidenröslein is a men's-choir setting (TTBB). It's transposed up an octave, so the soprano dolls sit in range.
- Syllable alignment: for every song, the soprano's syllable tokens equal its note slots exactly. Every note in every part has lyrics.
  - Melisma placement is my reading of each tune. The hymn files have no slurs, so it's unverified by ear.
- Songs run 18–80 s. Every song renders in about 2 s or less, and all 8 dolls sing in every song.

## Round 2 (2026-10-19): 11 more songs, 31 in total

- **Screening.** All 174 Mutopia SATB MIDIs were run through the homophony gate, and 123 passed. From those I picked well-known pieces with public-domain texts:
  - Holy, Holy, Holy; O God, Our Help; Abide with Me; Nearer, My God, to Thee; Fairest Lord Jesus; Angels from the Realms of Glory; Once in Royal David's City; Rock of Ages; Immortal, Invisible
  - Lobe den Herren; Ännchen von Tharau (CC BY)
- **Skipped**, because the import doesn't split them cleanly: Jesus Christ Is Risen Today (the soprano line comes out scrambled) and It Came Upon the Midnight Clear (where the soprano rests, it picks up the alto's notes).
- **Import fix.** A 4-track MIDI can carry chords inside one part (Nearer, My God's alto track). Only one note per start time keeps its lyric through the MIDI file, so `toSatb` now keeps the top note of each chord. The 20 existing songs are unchanged by this.

## Fix (2026-10-19): Silent Night words out of step

The user heard: "especially the beginning and then towards the end the words get off of the tune … a little ahead."

- **The end:** the lyric file had no hold after the first "peace", but the melody holds it for an extra note. Every later syllable came one note early. The fix is `… peace _ sleep in heav-en-ly peace _`.
- **The beginning:** tenor and bass sing "Si-lent" and "Ho-ly" on one long note. Parts that follow the soprano took only the syllable at their note's start, so they sang "Sigh … night". Now such a note is split wherever the soprano starts a new syllable, and re-sung on the same pitch. A soprano hold (`_`) doesn't split it (`tests/phonemize.test.ts`, "re-sung").
- **Library-wide:** 18 songs with soprano-only lyrics gained between 1 and 24 re-sung notes. The First Noel gained the most, 24.
