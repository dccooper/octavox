# Feature: barbershop standards

**Goal:** add 8 barbershop standards (choruses), each a four-part close-harmony arrangement generated from a CC0 lead sheet
(melody + lyrics + chord symbols).

User decision (2026-12-12): barbershop yes (doo-wop no, for copyright). Pick 5-10 standards, then commit and push.

**Source:** *The Public Domain Song Anthology* (Berger & Israels, Aperio Press 2020), CC0 1.0, MusicXML from
https://dataverse.lib.virginia.edu/dataset.xhtml?persistentId=doi:10.18130/V3/C4RD06. Songs 1899-1910 (public domain in the US).

## Flow
`npx tsx tools/barbershop.ts LEADSHEET.xml [--bpm N] [--title T] > NAME.song.json` (tempo defaults to the score's), then `tools/song.ts` as usual.

## Acceptance criteria
1. **Chords from MusicXML:** each line lists its `<harmony>` symbols as `{ at, root, kind, bass }` (beats, pitch classes).
2. **Voicing** (one chord per melody note; a chord change under a held melody note splits the other three parts):
   - Lead = the melody, sung by the alto doll (A). Tenor (S) is a chord tone above the lead (at most 9 semitones above):
     the lowest on the first note, then the one nearest the previous tenor, so it moves smoothly. On a four-note chord it avoids the bass's note.
   - Bass (B) is the chord's bass note (root, or the slash bass), the octave nearest its previous note. When the lead sings the root of a
     four-note chord, the bass takes the fifth, so all four notes sound.
   - Baritone (T) takes the chord tone still missing (third, then seventh, then fifth; else the root), nearest its previous note.
   - Rests in the melody are rests in every part.
   - `diminished` is voiced as a diminished seventh (the period sheet-music meaning). Ninths keep their four-note core;
     `none` (N.C.) keeps the previous chord.
3. **Words:** all four parts sing the melody's words. A split note holds (`_`). Every part has its own lyric line.
4. **Range:** the song is transposed so the lead's range is centred at MIDI 64. The soprano (tenor) test range still holds.
5. Songs go in a new `Barbershop` optgroup, with a `songs/SOURCES.md` row each.

## Out of scope
Tags and endings that are not in the lead sheet, swipes beyond chord changes, just intonation, verse sections.
