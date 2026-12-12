# Song format (.song.json)

A `.song.json` is a small file an LLM (or you) can write. It is converted offline to the
`.mid` + `.lyrics.txt` pair the player already loads. No new runtime format.

## Format

```json
{"title":"Mini","lang":"en","bpm":60,"parts":{"S":{"notes":[[60,1],[62,1],[64,1],[65,1]],"lyrics":"All peo-ple that"}}}
```

- `title`: display name. `lang`: espeak language code (`en`, `de`, `la`, ...). `bpm`: beats per minute.
- `parts`: any of `S`, `A`, `T`, `B` (Soprano, Alto, Tenor, Bass). `S` is required.
- `notes`: list of `[midi, beats]`. MIDI 0 is a rest. Beats must be greater than 0. Notes follow each other in time.
- `lyrics` (optional per part): words split with `-` into syllables. `_` holds the previous vowel for one more note.
  A part without `lyrics` sings the soprano syllables.

## Validation rules

- One syllable (or `_`) per sounding note; rests take none. A mismatch is an error such as
  `S: 2 syllables for 3 notes`.
- Pitch must be 0..127, beats greater than 0, part names only S, A, T, B.
- Non-ASCII lyrics (ä, ö, å) are fine.

## Commands

1. Convert: `npx tsx tools/song.ts my-song.song.json songs`
   writes `songs/my-song.mid` and `songs/my-song.lyrics.txt`, and prints an `<option>` line.
2. Paste that printed `<option value="my-song.mid">...</option>` line into the song `<select>` in `index.html`.

Errors go to stderr, the exit code is non-zero, and nothing is written.

## Prompt for an LLM

> Write a `.song.json` for a public-domain song only (no copyrighted melodies or lyrics).
> Output only JSON: `{"title","lang","bpm","parts":{"S":{"notes":[[midi,beats],...],"lyrics":"..."}}}`.
> Use one syllable or `_` per sounding note, split words with `-`, and use midi 0 for a rest.
> Ranges: S 60-81, A 55-74, T 48-69, B 40-62. Add A, T, B parts only if you are sure of them;
> a part without lyrics sings the soprano words. The syllable count must equal the number of non-rest notes.

## Worked example

`tests/fixtures/mini.song.json` has four soprano notes (C, D, E, F, one beat each at 60 bpm) with lyrics
`All peo-ple that`: four syllables for four notes.

```
npx tsx tools/song.ts tests/fixtures/mini.song.json songs
<option value="mini.mid">Mini (EN)</option>
```
