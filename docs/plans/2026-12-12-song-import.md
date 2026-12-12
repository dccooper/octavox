# Song import (MusicXML, ABC): design and plan

**Goal:** turn MusicXML and ABC scores into `.song.json` through a line inventory that the LLM in Claude Code maps to S/A/T/B, with per-word phoneme overrides.
**Architecture:** offline tools under `tools/`: two parsers produce a shared `Lines` shape (`tools/score.ts`), `lines.ts` prints the inventory and builds the `.song.json`, and the existing `song.ts` converts it.
**Tech stack:** TypeScript (strict), Vitest, tsx. No new dependencies; `.mxl` is unzipped with `node:zlib`.
**Spec:** `docs/features/song-import.md`
**Detail:** contracts
**Target-min:** 11

## Design

User: sources MusicXML and ABC; the LLM is Claude Code itself; espeak-ng plus LLM phoneme overrides.

- Ruling: a word-level `phonemes` map in `.song.json`, not inline lyric syntax (because the lyric token rules are shared by three counters, and a map leaves them untouched).
- Ruling: `tools/score.ts` (types only) was written by the coordinator before dispatch (because it is 4 lines that every task imports; no logic).
- Ruling: one tempo per piece (spec out of scope); parsers keep the first tempo.
- Ruling: docs and the `/add-song` command come last (T5), since docs follow code.
- Ruling: T5 keeps its edges from T1-T4 despite the examples (because its end-to-end tests execute the real parsers and CLI; a stub cannot make them pass).

Global constraints: ESM TypeScript, `strict`, the compact style of `tools/songjson.ts` (named constants, `ponytail:` comments for deliberate limits). Fast tests: `npx vitest run <paths>`. Types: `npx tsc --noEmit`. Never add dependencies. Types: `Line { id; name; notes: [number, number][]; lyrics: string }` and `Lines { title; composer; bpm; lines: Line[] }` from `tools/score.ts`. The `.song.json` rules are in `docs/song-format.md`: lyrics tokens split on whitespace and `-`, with `_` a hold, and the count must equal the sounding notes. Errors are `Error` with the message given in the spec.

```mermaid
flowchart LR
  MX["score .musicxml/.mxl"] --> RM["musicxml.readMusicXml"] --> L["Lines"]
  ABC["score .abc"] --> RA["abc.readAbc"] --> L
  L --> INV["lines.inventory (LLM reads)"]
  L --> SJ["lines.linesToSongJson (LLM map)"] --> J[".song.json + phonemes"] --> SONG["song.ts"] --> MID["songs/*.mid + .lyrics.txt"]
```

## Task graph

```mermaid
flowchart LR
  T1[musicxml]
  T2[abc]
  T3[lines]
  T4[overrides]
  T5[e2e and docs]
  %% taskgraph
  T1 --> T5
  T2 --> T5
  T3 --> T5
  T4 --> T5
```

```mermaid
%% schedule
gantt
  title Predicted schedule (mm:ss)
  dateFormat X
  axisFormat %M:%S
  section lane 1
  T3 lines inventory and mapping :t3, 0, 264s
  T5 end-to-end test and workflow docs :t5, 264, 266s
  section lane 2
  T4 phoneme overrides :t4, 0, 255s
  section lane 3
  T2 ABC reader :t2, 0, 154s
  section lane 4
  T1 MusicXML reader :t1, 0, 151s
```

critical path: T3 → T5 (8.8 min) · peak width 4 · predicted build 8.8 min · predicted total ≈ 12.3 min (target ✗ 11.0)

## Parsers

**Probe entry:** call=tools/musicxml.readMusicXml · call=tools/abc.readAbc

### T1 MusicXML reader · Complexity 5 (O-2) · Est. context 40k
**Owns:** tools/musicxml.ts, tests/musicxml.test.ts
**Components:** 1
**LOC owned:** 170
**Tests:** fast
**Model:** sonnet
**Est. time:** 3 min
**Consumes:** none
**Produces:** musicxml.readMusicXml(bytes: Uint8Array) -> Lines
e.g. readMusicXml(<1 part P1 "Soprano", divisions 1, notes C5 q "Si" begin, D5 q "lent" end, rest q, E5 h "night" single>) -> {title: "", composer: "", bpm: 100, lines: [{id: "P1/1", name: "Soprano", notes: [[72,1],[74,1],[0,1],[76,2]], lyrics: "Si-lent night"}]}
e.g. a note with `<alter>1</alter>` on F4 -> 66; two notes tied (q + q) -> one [pitch, 2]; a sounding note without a lyric after "night" -> lyrics "Si-lent night _"
**Review Focus:** `test_two_voices`: one part with `<voice>1` and `<voice>2` separated by `<backup>` gives lines P1/1 and P1/2 with their own notes; `test_chord_top`: a `<chord/>` note keeps the higher pitch only; `test_mxl`: a zip (built in the test with node:zlib deflateRawSync and a hand-written local header plus `META-INF/container.xml`) unzips to the same Lines as the plain XML; `test_tempo`: `<sound tempo="72"/>` gives bpm 72; `test_title`: `<work-title>` is used, else `<movement-title>`; `test_entities`: lyric text `&amp;` and `&#228;` decode to `&` and `ä`; `test_no_lyrics`: a part without lyrics gives `lyrics: ""`; `test_bad`: non-XML input throws `not a MusicXML score`.
**Test code (verbatim):** the e.g. lines and named tests, with small inline XML strings.
**Steps:** 1 failing tests, 2 run: FAIL, 3 implement (a small tag tokenizer; no XML library), 4 run: PASS
**Notes:** handle `score-partwise` only. Pitch = (octave+1)·12 + step semitone + alter. Beats = duration/divisions (divisions may change per measure). `<forward>` inserts a rest in that voice; `<grace/>` notes are skipped; voices default to "1". The `.mxl` reader parses the zip central directory and uses `container.xml` rootfile.

### T2 ABC reader · Complexity 6 (O-2) · Est. context 40k
**Owns:** tools/abc.ts, tests/abc.test.ts
**Components:** 1
**LOC owned:** 190
**Tests:** fast
**Model:** sonnet
**Est. time:** 3.5 min
**Consumes:** none
**Produces:** abc.readAbc(text: string) -> Lines
e.g. readAbc("X:1\nT:Test\nC:Anon\nM:3/4\nL:1/4\nQ:1/4=90\nK:G\nB A G|d2 z|\nw:Si-lent night") -> {title: "Test", composer: "Anon", bpm: 90, lines: [{id: "1", name: "1", notes: [[71,1],[69,1],[67,1],[74,2],[0,1]], lyrics: "Si-lent night _"}]}
e.g. K:G makes F sound F#: "F" -> 66; "=F" -> 65; "^c" then "c" in the same bar -> 73, 73; after "|" -> 72
**Review Focus:** `test_voices`: `V:S name="Soprano"` and `V:A` blocks give lines "S" (name Soprano) and "A"; `test_lengths`: with L:1/8, "A2 A/ A3/2 A/2" -> beats (quarter = 1 beat) 1, 0.25, 0.75, 0.25; `test_octaves`: "C, C c c'" -> 48, 60, 72, 84; `test_tie`: at L:1/8, "A2-A2" -> one [69, 2]; `test_chord`: "[CEG]2" -> [67, beats]; `test_broken`: "A>B" at L:1/8 -> 0.75 and 0.25; `test_lyric_symbols`: `w:` with `*` skips a note (gives `_`), `~` joins two words onto one note, `_` holds; `test_minor_key`: K:Am has no accidentals, K:Dm gives Bb (B -> 70); `test_bad`: text without `K:` throws `not an ABC tune`.
**Test code (verbatim):** the e.g. lines and named tests.
**Steps:** 1 failing tests, 2 run: FAIL, 3 implement, 4 run: PASS
**Notes:** beats count quarter notes: beats = length × L × 4. Q defaults to 1/4=100; `Q:1/4=90` and a bare `Q:90` are both accepted. Only the first tune (first X:) is read. Ignore decorations `!..!`, `+..+`, slurs `()`, grace `{}`, chord symbols `"..."` and inline fields `[K:..]` (ponytail: the key change is ignored). Modes: maj, min/m, dor, mix, lyd, phr, loc.

## Tools

**Probe entry:** call=tools/lines.linesToSongJson · run=npx tsx tools/lines.ts

### T3 lines inventory and mapping · Complexity 4 (O-2) · Est. context 32k
**Owns:** tools/lines.ts, tests/lines.test.ts
**Components:** 2
**LOC owned:** 110
**Tests:** fast
**Model:** sonnet
**Est. time:** 2.5 min
**Consumes:** none
**Produces:** lines.inventory(l: Lines) -> string · lines.linesToSongJson(l: Lines, map: Partial<Record<'S'|'A'|'T'|'B', string>>, opts?: {transpose?: number; lang?: string}) -> SongJson
e.g. inventory({title:"T",composer:"C",bpm:90,lines:[{id:"1",name:"Sop",notes:[[72,1],[0,1],[76,2]],lyrics:"a b"}]}) -> contains "1  Sop  range 72-76  notes 2  syllables 2  a b"
e.g. linesToSongJson(<that Lines>, {S:"1"}, {lang:"it"}) -> {title:"T",lang:"it",bpm:90,parts:{S:{notes:[[72,1],[0,1],[76,2]],lyrics:"a b"}}}
**Review Focus:** `test_unknown_line`: map {S:"P9/1"} throws `unknown line P9/1`; `test_s_required`: a map without S throws `S part is required`; `test_trim`: when every mapped line starts with a rest of at least 2 beats, the shared 2 beats are removed; `test_transpose`: transpose 12 adds 12 to sounding pitches and leaves rests at 0; `test_lyricless`: a mapped A line with lyrics "" gets no `lyrics` key; `test_valid`: the output passes `parseSongJson(JSON.stringify(out))`; `test_cli_inventory`: `main(["x.abc"])` with an injected reader prints the inventory (export `main(argv, read?)` for testing; the real CLI picks readMusicXml for .musicxml/.xml/.mxl and readAbc for .abc via dynamic import).
**Test code (verbatim):** the e.g. lines and named tests.
**Steps:** 1 failing tests, 2 run: FAIL, 3 implement, 4 run: PASS
**Notes:** CLI: `npx tsx tools/lines.ts IN [--map S=id,A=id,T=id,B=id] [--transpose N] [--lang L]`. Without --map it prints the inventory, with --map the `.song.json` (2-space JSON) on stdout. Default lang "en". The title comes from Lines.title, or the file name if empty. Inventory line format: `id  name  range lo-hi  notes N  syllables M  <first 40 chars of lyrics>`; the header line gives title, composer and bpm.

### T4 phoneme overrides · Complexity 3 (O-2) · Est. context 30k
**Owns:** tools/songjson.ts, tools/song.ts, tests/songjson.test.ts, tests/song-cli.test.ts
**Components:** 2
**LOC owned:** 50
**Tests:** fast
**Model:** sonnet
**Est. time:** 2 min
**Consumes:** none
**Produces:** songjson.SongJson.phonemes?: Record<string, string> · songjson.overrideFn(sj: SongJson, base: (w: string, n: number) => string[]) -> (w: string, n: number) => string[]
e.g. overrideFn({..., phonemes: {"Kyrie": "K IY R IY EH"}}, base)("kyrie", 3) -> ["K","IY","R","IY","EH"]
e.g. overrideFn({... no phonemes}, base)("x", 1) -> base("x", 1)
**Review Focus:** `test_unknown_code`: phonemes {"kyrie": "K QQ"} throws `phonemes["kyrie"]: unknown code QQ` (codes = keys of PHONEMES in src/phonemes.ts); `test_not_object`: phonemes as an array throws `phonemes must be an object of word -> codes`; `test_case`: the lookup ignores case and curly apostrophes (`ch’io` matches key `ch'io`); `test_cli_override`: song.ts on a fixture with `"phonemes": {"all": "AO L"}` writes a .mid whose first note's phonemes are `AO L`.
**Test code (verbatim):** the e.g. lines and named tests.
**Steps:** 1 failing tests, 2 run: FAIL, 3 implement; song.ts passes `overrideFn(sj, (w, n) => phonemizeWord(w, sj.lang, n))` to applyLyrics, 4 run: PASS

## Integration

**Probe entry:** run=npx tsx tools/lines.ts

### T5 end-to-end test and workflow docs · Complexity 3 (O-2) · Est. context 35k
**Owns:** tests/import-e2e.test.ts, tests/fixtures/round.abc, tests/fixtures/round.musicxml, docs/song-import.md, .claude/commands/add-song.md, docs/song-format.md
**Components:** 2
**LOC owned:** 120
**Tests:** fast
**Model:** sonnet
**Est. time:** 2.5 min
**Consumes:** musicxml.readMusicXml(bytes: Uint8Array) -> Lines (T1) · abc.readAbc(text: string) -> Lines (T2) · lines.linesToSongJson(l: Lines, map: Partial<Record<'S'|'A'|'T'|'B', string>>, opts?: {transpose?: number; lang?: string}) -> SongJson (T3) · songjson.overrideFn(sj: SongJson, base: (w: string, n: number) => string[]) -> (w: string, n: number) => string[] (T4)
**Produces:** none
**Review Focus:** `test_e2e_abc`: a 2-voice ABC fixture (S and A, 8 bars, "Frère Jacques"-style public-domain text in French, lang fr) runs readAbc → linesToSongJson {S, A} → parseSongJson → songJsonToSong + applyLyrics with overrideFn; every sounding S note has phonemes; `test_e2e_musicxml`: the same piece as MusicXML gives the same S notes and lyrics as the ABC route; `test_cli_runs`: `npx tsx tools/lines.ts tests/fixtures/round.abc` exits 0 and lists lines S and A.
**Test code (verbatim):** the named tests.
**Steps:** 1 write fixtures and tests, 2 run: PASS (or fix your fixture), 3 write docs/song-import.md (the flow in spec §Flow, licence rules, a worked example with the fixture) and `.claude/commands/add-song.md` (a Claude Code slash command whose body tells Claude: fetch or read $ARGUMENTS, check the licence, run the inventory, choose and justify the S/A/T/B lines and ranges S 60-81 A 55-74 T 48-69 B 40-62, write the .song.json, check espeak output with `phonemizeWord` and add overrides, run song.ts, add the option to index.html and a SOURCES.md row, and render a check), and add a "Phoneme overrides" section to docs/song-format.md, 4 run the full fast suite and `npx tsc --noEmit`: PASS

## Review Focus

- Parsers (parser, deep/encoding/numeric): non-ASCII lyrics (é, ä, å), CRLF line ends, dotted and tuplet durations giving non-integer beats (keep exact fractions, e.g. 1/3), divisions changing mid-piece, empty parts. In T1 and T2: `test_triplet` gives beats summing to 1 within 1e-9 for three triplet eighths.
- lines CLI (CLI, protocol/file): bad `--map` syntax (`S` without `=`) throws `bad --map entry S`; a file extension other than .musicxml/.xml/.mxl/.abc throws `unknown score type .pdf`. Add both to T3.

## Self-review

Acceptance Criteria coverage: §1 T1, §2 T2, §3 T1+T2, §4 T3, §5 T4, §6 T5. No two concurrent tasks share a file. Edges exist only into T5, whose tests run the real parsers.
