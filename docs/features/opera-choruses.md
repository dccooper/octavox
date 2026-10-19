# Feature: Opera choruses

> **Status**: Complete pending listen (2026-10-19)
> **Branch**: `feature/opera` (from `feature/more-songs`)

## Goal

Add choruses from opera to the library. The user lifted the licence limit ("license doesn't really matter", personal use) and chose to do this before opening Octavox up to any MIDI file.

## Acceptance Criteria

- [x] `tools/import.ts` takes the tracks named exactly Soprano/Alto/Tenor/Bass from a full score and drops instruments and soloists (`tests/import.test.ts`).
- [x] Leading silence, such as a solo before the chorus, is trimmed. All 29 previously imported songs rebuild byte-identical.
- [x] Lyrics files accept a held syllable inside a word: `Si-_-lent` phonemizes "Silent" and holds the first vowel (`tests/phonemize.test.ts`).
- [x] Every part sings its own words from the MIDI's lyric events, so imitative choruses are allowed. The homophony check applies only to songs whose lyrics give the soprano line alone (`tests/songs.test.ts`).
- [x] Every new song has exactly one syllable or held mark per note in every part (no phonemize warnings) and is listed in `SOURCES.md` and `index.html`.
- [ ] Listened to by the user.

## Source

Mutopia has almost no opera choruses. CPDL does, but cpdl.org blocks scripted access, so the MIDIs came from the Internet Archive's copies of CPDL files. Purcell's *Dido and Aeneas* (CPDL full-score edition) was the one opera archived complete with per-part lyric events. 13 of its choruses are in the library. The `S:/A:/T:/B:` lyric lines were extracted from the MIDI lyric events by a scratch script, which isn't in the repo.

## Out of Scope

- Verdi, Wagner, Weber and other 19th-century choruses: not in the archive with words, and not on Mutopia.
- Arias (solo plus accompaniment): this is the job of the next feature, playing any MIDI file.
