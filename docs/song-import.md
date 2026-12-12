# Importing a song from a score

Turn a MusicXML or ABC score into a `.song.json`, then into `songs/*.mid` plus `.lyrics.txt`.
In Claude Code, `/add-song <file or URL>` runs this whole flow. The `.song.json` rules are in `song-format.md`.

## Licence rules

- Personal, non-commercial project: public domain, CC0, CC BY and non-commercial licences (CC BY-NC, the music21 corpus) are all fine. Stop only if a licence is unclear or forbids personal use.
- Never import copyrighted modern editions or lyrics.
- Record every import in `songs/SOURCES.md` with the source URL and the licence (CC BY also needs the credit).

## Where to find sources

- Mutopia Project (mutopiaproject.org): public domain or CC BY, MusicXML downloads.
- OpenScore on GitHub or MuseScore exports: CC0 MusicXML or `.mxl`.
- abcnotation.com: traditional tunes in ABC.
- CPDL blocks automated access; do not use it.

## Flow

1. Print the inventory (every vocal line with name, range, note count, syllable count, first words):
   `npx tsx tools/lines.ts IN.musicxml` (also `.mxl`, `.xml`, `.abc`)
2. Choose the S/A/T/B lines (and a transposition) and write the `.song.json`:
   `npx tsx tools/lines.ts IN --map S=<id>,A=<id>,T=<id>,B=<id> [--transpose N] [--lang L] > OUT.song.json`
   Parts are trimmed to a common start. The default lang is `en`.
3. Spot-check espeak output for odd words (see below) and add `phonemes` overrides.
4. Convert: `npx tsx tools/song.ts OUT.song.json songs`, paste the printed `<option>` into the right `<optgroup>` of the song `<select>` in `index.html`,
   and add a `songs/SOURCES.md` row.
5. MusicXML with fermatas (chorales): hold them once with
   `npx tsx tools/fermata.ts songs/NAME.mid IN.mxl --bpm <song bpm> [--beats 1] > tmp.mid && mv tmp.mid songs/NAME.mid`.
   It stops with an error if a fermata does not fall on a soprano note end (wrong bpm, or the parts were trimmed at the start).

## Choosing parts

| Part | Range (MIDI) |
|------|--------------|
| S | 60-81 |
| A | 55-74 |
| T | 48-69 |
| B | 40-62 |

Pick lines inside the range; use `--transpose` (semitones, often 12 or -12) to fit. For opera, use the chorus SATB staves,
not the solo or orchestra lines. If only a solo line exists, the LLM may arrange a simple A/T/B from the piano reduction,
and must say so in `songs/SOURCES.md`. A part without lyrics sings the soprano words.

## Checking pronunciation

Print espeak's phonemes for a word, then compare them with how it should sound:

```
npx tsx -e "import {phonemizeWord} from './tools/phonemize'; console.log(phonemizeWord('Kyrie','la',3))"
```

If a word is wrong, add it to `phonemes` in the `.song.json` (codes are listed in `src/phonemes.ts`):

- church Latin: `"Kyrie": "K IY R IY EH"`
- Italian: `"ch'io": "K IY OW"`

## Worked example

`tests/fixtures/round.abc` (and the same piece as `round.musicxml`) is "Frère Jacques", a public-domain round: S, and A entering two bars later.

```
npx tsx tools/lines.ts tests/fixtures/round.abc
npx tsx tools/lines.ts tests/fixtures/round.abc --map S=S,A=A --lang fr > frere-jacques.song.json
npx tsx tools/song.ts frere-jacques.song.json songs
```

For the MusicXML file the ids are `P1/1` and `P2/1`. `tests/import-e2e.test.ts` runs both routes.
