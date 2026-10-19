# Octavox Phase 1 (singing player): review plan

## Summary
A web page that runs on your machine, where eight ASCII characters sing three choral songs (Silent Night, O Tannenbaum, Helan går) in vintage speech-chip voices, harmonizing in four parts, each part doubled. You can mute or solo singers, see who is singing and what syllable, and save the performance as a WAV file. Everything follows SPEC.md, Phase 1. The firmware research is a separate track with its own brief and isn't part of this build.

## What you will get
- `npx vite` opens a page with a song picker, play/pause, a "Render WAV" button, and eight distinct ASCII singers.
- Each singer's mouth changes shape with the sound being sung. Its current syllable shows underneath it. Click to mute, shift-click to solo.
- Three songs with lyrics in English, German, and Swedish, stored as ordinary MIDI files.
- A small offline tool that turns song lyrics into the phonetic spellings the singers use.
- An automated test suite: pitch accuracy, vowel accuracy, file reading, who sings what, muting, and the WAV file format.

## What will be built
| Part | What it does | Size | Built by |
|---|---|---|---|
| Project skeleton | Sets up the dev server, the test runner, and an empty page | S | a fast helper |
| Sound table | Lists every speech sound with its vowel resonances, timing, and mouth shape | M | a careful helper |
| Voice engine | Turns a list of notes and sounds into a singing waveform, with vibrato and lo-fi grit | L | a careful helper |
| Song reader | Reads MIDI files: the notes, the tempo, and the per-note phonetic lyrics | M | a careful helper |
| Choir arranger | Gives the four song parts to the eight singers and keeps every note in each singer's range | S | a careful helper |
| WAV maker | Mixes the eight voices and packages them as a downloadable WAV file | S | a fast helper |
| Singer drawings | The eight ASCII characters, with slots for eyes and mouth | S | a fast helper |
| Player page | Song picker, play/pause, mute/solo, and moving mouths in sync with the sound | M | a careful helper |
| Lyrics tool | Calls espeak-ng and splits each word's sounds across its notes | M | a careful helper |
| Songs | Finds the three public-domain choral MIDI files and adds their phonetic lyrics | M | a careful helper |
| End-to-end check | Confirms a real song goes from file to finished audio | S | a careful helper |

## How it fits together
```mermaid
flowchart LR
  S["Song files (MIDI + phonetic lyrics)"] --> R[Song reader]
  R --> A[Choir arranger]
  A --> V[Voice engine]
  T[Sound table] --> V
  V --> P[Player page]
  V --> W[WAV maker]
  D[Singer drawings] --> P
  T --> P
  L[Lyrics tool] -.offline.-> S
  P --> U[You]
  W --> U
```

## How it gets built
```mermaid
flowchart TB
  K[Project skeleton]
  subgraph W1["Wave 1, all in parallel, each against agreed interfaces"]
    T[Sound table]
    V[Voice engine]
    R[Song reader]
    A[Choir arranger]
    W[WAV maker]
    D[Singer drawings]
    P[Player page]
    L[Lyrics tool]
  end
  L --> S[Songs]
  W1 --> E[End-to-end check]
  S --> E
```
Every part is built at the same time against agreed interfaces, using stand-ins for its neighbours. Only the songs wait, because they need the lyrics tool. The end-to-end check runs last, using the real parts.

## Decisions you can change
- Sample rate: 22050 Hz, lo-fi and light on memory (default) | 44100 Hz
- Lo-fi grit: on by default with a toggle (default) | off
- Playback: render the whole song first, then play (default) | real-time synthesis
- Lyrics alphabet: ARPABET-style codes plus a few German and Swedish vowels (default) | IPA symbols
- Song source: CPDL public-domain arrangements (default) | you supply MIDI files
- **Needs your OK**: running `git init`, with one commit per finished part on a `superlite/singing-player` branch. Installing `vite`, `vitest`, `typescript`, `tsx` (dev only). Installing `espeak-ng` with `sudo apt install`.

## Risks
- **Doesn't sound like Choir** (assumption A1): the sound table is tuned against chipspeech-style targets, and you judge by ear at the end. Tuning is a short follow-up, not a rebuild.
- **No usable MIDI files for a song** (A2): the songs step enters the notes from the public-domain score instead. Slower, not fatal.
- **espeak-ng gets Swedish or German wrong** (A4): its phonetic spellings are plain text in the song, so fixing one is a one-line edit.
- **Rendering is slow** (A5): it's measured in the end-to-end check. Over about 5 seconds, it moves into the background.
- **Mouths drift out of sync**: they read the audio clock, not timers, so they stay in sync.

## Out of scope
Firmware research (its own brief), the full 20–26 songs, 8-part arrangements, live keyboard or MIDI input, cartoon art, typing plain-text lyrics in the page, hosting, and the dolls' physical behaviours (tap, tilt, finding each other).

## How we will know it works
- All three songs play start to finish, and the words are recognisable in songs you know.
- Muting a singer silences it and closes its eyes. Soloing leaves only that singer.
- Every mouth moves only while its singer is singing.
- "Render WAV" saves a file that plays in any audio player.
- The test suite passes, with the raw output shown.
- You A/B the Silent Night WAV against a TE Choir video clip and call it "same family".

## Rough time and cost
11 parts. Most of them are built in parallel, so about 25–45 minutes from start to finish and roughly $6–15. These numbers are rough until the machine plan is checked. Finding the songs and fixing their lyrics is the slowest part.
