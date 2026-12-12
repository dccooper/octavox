# Tuning loop: one measured step at a time

How sound changes are made in Octavox. This is adapted from Chimera's hill climb ([docs/hill-climb](https://github.com/jamesondh/chimera-vocal-synth/tree/main/docs/hill-climb)), but our judge is the Choir reference recording, not a real singer: the target is robotic and Choir-like, not human.

## The judge

```sh
npx tsx tools/measure.ts [song.mid] [ref.wav]   # defaults: songs/silent-night.mid, choir_sample_silent_night.wav
```

It renders the 8-voice mix the way the UI does and prints JSON:

| Field | Meaning |
|---|---|
| `rms` | RMS error (dB) of the 16 1/3-octave band levels, 160–5000 Hz, each relative to its own total. **The deciding number.** |
| `err2k` | Ours minus the reference in the 2 kHz band (the old "too bright" band). |
| `above5k` | Share of energy above 5.5 kHz, ours and the reference. |
| `peak` | Mix peak before export normalisation (stays under 1.0). |

## Rules

1. **One hypothesis per experiment.** Name the cause and what you expect to move before you change anything.
2. **Re-measure the baseline first**, on the commit you start from. Never trust a number from an old doc: the 2.3 dB in `choir-match-2.md` came from scripts that were never saved and doesn't reproduce.
3. **Keep a change only if** `rms` doesn't rise by more than 0.1 dB and `npx vitest run` and `npx tsc --noEmit` pass. A change made for clarity (e.g. consonants) may move single bands. Say which, and why that's acceptable.
4. **Don't chase the last few dB** at the cost of clarity (the 25% glide depth fitted better but flattened the words).
5. **Leave A/B WAVs** (before and after: Silent Night mix, the soprano line, one more song) and log the experiment in [log.md](log.md).
6. **The user listens before merge.** The ear overrules the number.

## Asking an assistant to run an experiment

Point it at this file and `log.md`, give it one hypothesis (e.g. "the AY vowel's F2 is too high: compare with Chimera's measured F2"), and ask for the log entry, the measure JSON before and after, and the WAV paths.
