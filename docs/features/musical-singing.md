# Feature: Musical singing

> **Status**: Complete pending listen (2026-10-19)
> **Branch**: `feature/musical-singing`

## Goal

Notes stop being rendered identically. Phrases swell and ease off, there are breaths between lines, longer notes carry a slight accent, the eight dolls sound like an ensemble rather than eight copies of one voice, and vowels bend toward the consonant that follows them. Everything stays subtle: Choir's sound is clean and synthetic.

## Acceptance Criteria

Pure functions are exported from `src/synth.ts` and tested in `tests/musical.test.ts`.

- [x] **`phraseShape(notes)`** returns one `{ gain, dur }` per note, in start order.
  - **Phrase ends.** A note ends a phrase when the gap to the next note is at least 0.1 s, or when it is at least 2× the voice's median note length and a next note follows. The last note also ends a phrase.
  - **Arc.** Gain rises from 0.85 at the phrase start to 1.0 at 60% of the phrase (by time), then falls to 0.8 at its end. It is sampled at each note's midpoint, so each note has one gain.
  - **Accent.** Gain is also multiplied by `1 + 0.12 × clamp(log2(dur / median), −1, 1)`.
  - **Breath.** A phrase end directly followed by the next note (gap under 0.1 s) is shortened by 0.12 s, to at least 50% of its length.
- [x] **`ensemble(voice)`** gives doll `voice` (0–7) a fixed pitch offset within ±5 cents, an onset delay of 0–12 ms, and a vibrato rate within 5.5 ± 0.3 Hz.
  - No two dolls share all three values.
  - With `voice` undefined, the offsets are 0 / 0 / 5.5, so existing renders and tests are unchanged.
- [x] **`renderVoice` applies all of these:**
  - phrase gain after the vowel AGC, so the AGC can't undo it;
  - breath shortening;
  - the ensemble values, through a new optional `VoiceOpts.voice`.
  - The UI and the e2e test pass the doll's index as `voice`.
- [x] **Anticipatory coarticulation.** In the last 40 ms of a vowel that is followed by a consonant in the same note, F1–F3 move 40% of the way toward the consonant's formants. `formantTarget(...)` is a pure function, tested directly.
- [x] Render checks:
  - a doll with `voice: 3` has its f0 shifted by its cents offset (±1 cent);
  - a breath shows as a ≥ 6 dB dip just before a phrase boundary;
  - the middle of a phrase is louder than its last note.
- [x] All existing tests pass. The Silent Night level spread (10–90%), measured against the old setting, is reported against Choir's 10.3 dB.

## Out of Scope

- Lexical stress from espeak (the accent uses note length instead).
- Random humanisation. All offsets are fixed, so renders stay deterministic.
- Coarticulation at note boundaries (consonants at the start of a note already blend in over 30 ms).

## Implementation Notes

Measured against the Choir reference, using the old self-written Silent Night setting so the numbers compare with earlier ones:

| | Choir | Before | Now |
|---|---|---|---|
| Level spread (10–90%) | 10.3 dB | 10.2 dB | 10.7 dB |
| Band error, 160–5000 Hz | — | 2.32 dB | 3.00 dB |

- Most of the band-error rise comes from the ensemble offsets: 2.69 dB without them. Unisons across doll pairs no longer add up exactly in phase, so 250–400 Hz and 800 Hz rise about 3 dB relative to the 500 Hz peak.
- Coarticulation doesn't change the long-term spectrum.
- Not refitted. The lofi EQ can be refitted if it sounds bassier by ear.
