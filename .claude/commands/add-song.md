---
description: Import a public-domain score (MusicXML or ABC, file or URL) as a choir song
---

Add the song from `$ARGUMENTS` to the choir. Follow `docs/song-import.md` and `docs/song-format.md`.

1. Fetch or read `$ARGUMENTS` (a file path or URL). Save a URL download under a temporary directory, not in the repo.
2. Check the licence. This is a personal, non-commercial project: public domain, CC0, CC BY and non-commercial licences (e.g. CC BY-NC, the music21 corpus) are all fine. If the licence is unclear or forbids personal use, stop and tell the user. Never use CPDL (it blocks automated access).
3. Run the inventory: `npx tsx tools/lines.ts <file>`.
4. Choose the S/A/T/B lines and a transposition. Justify each choice against the ranges S 60-81, A 55-74, T 48-69, B 40-62. For opera use the chorus SATB staves, not solo or orchestra lines. If only a solo line exists, you may arrange simple A/T/B from the piano reduction and must say so in `songs/SOURCES.md`.
5. Write the song: `npx tsx tools/lines.ts <file> --map S=<id>,A=<id>,T=<id>,B=<id> [--transpose N] [--lang L] > <name>.song.json` (in a scratch directory; only the .mid and .lyrics.txt go in `songs/`).
6. Check espeak output for odd words with `npx tsx -e "import {phonemizeWord} from './tools/phonemize'; console.log(phonemizeWord('<word>','<lang>',<syllables>))"`. Add `"phonemes": {"word": "CODES ..."}` for wrong words (codes are in `src/phonemes.ts`).
7. Convert: `npx tsx tools/song.ts <name>.song.json songs`. If `tests/songs.test.ts` says a part doesn't move with the soprano (melismas, echoes), don't drop the song: give A, T and B their own `lyrics` lines, each fitted to that part's own notes (one syllable or `_` hold per note, as in Joy to the World or Jesus Christ Is Risen Today). Echo passages get the words the part really sings.
8. Paste the printed `<option>` line into the right `<optgroup>` (Holiday, Hymns & chorales, Bach chorales, Opera & stage, Folk & part-songs) of the song `<select>` in `index.html`, and add a row to `songs/SOURCES.md` with the source URL, licence and text author.
9. Render a check (see the existing render tooling in `package.json` scripts or `tools/`), listen or inspect the result, and report what you chose and why.
