# Feature: Match the Choir reference recording

> **Status**: Complete pending retest by ear
> **Date**: 2026-10-19
> **Branch**: `feature/crisp-consonants`
> **Relates to phase**: Phase 1 follow-up

## Goal

Tune Octavox's Silent Night towards a reference recording of teenage engineering Choir's Silent Night. The recording was supplied by the user and is kept out of git (`*.wav` is ignored). The aim is a closer overall sound and more word-like singing.

## Method

- **Inputs:** the reference, converted to mono 22.05 kHz and trimmed to the 51 s of singing, compared with an Octavox render of the same song.
- **Comparison:** spectrograms side by side, viewed visually; a long-term average spectrum in 1/3-octave bands; the share of energy above 5.5 kHz; and the 10–90% spread of frame levels, which measures dynamics. The analysis scripts lived in the session scratchpad; none are in the repo.
- **Fitting:** filter settings were fitted by grid search against the reference's band levels.

## What the reference showed, and what changed

| Reference observation | Change | Test |
|---|---|---|
| Nothing above ~5 kHz, and a clean background with no quantisation hiss | lofi = 4.4 kHz 8th-order low-pass + 260 Hz high-pass + 1.1 kHz −12 dB dip. Bit reduction and sample-and-hold removed. | band-limit test (>6 kHz ≤ −40 dB) |
| Diagonal F2 glides of about 0.2 s inside "si-lent", "night", "ho-ly" | Diphthongs (AY, AW, EY, OW, OY) glide from 35% of the vowel, 75% of the way to the target (full depth overshot the 2 kHz band) | `diphthongs` tests, `formantsAt` |
| Straight tone first; vibrato only on long notes, about 1 s in | Vibrato starts at 0.6 s and fades in over 0.5 s | `vibrato` tests |
| Consonants are dark gaps with faint ticks, not hiss | Frication and aspiration noise lowered a further 12 dB | fricative test floor lowered to "present but faint" |
| Short silences before consonant-onset syllables (detached singing) | Notes followed by a consonant-onset note end 40 ms early | `articulation gaps` tests |
| One shared timbre across the voices | `formantScale` 1 for every doll | `choir.test.ts` |
| 4 kHz band ~12 dB stronger than a 4-formant voice gives | Fixed F5 at 4000 Hz, bandwidth 200 Hz, on a parallel branch at gain 0.03 (grid-fitted). A cascade F5 was tried first: best fit 3.55 dB, because it also lifted the 2–3 kHz bands. | `fifth formant` tests |

## Result

| Metric | Reference | Before (crisp-half) | Now |
|---|---|---|---|
| Energy above 5.5 kHz | −53 dB | −19 dB | −74 dB |
| Level spread (10–90%) | 10.3 dB | 7.2 dB | 10.1 dB |
| Band error, 160–5000 Hz (RMS) | — | ~6 dB | 2.3 dB (4.2 before F5, 2.9 before softer glides) |
| 4 kHz band | −22.6 dB | — | −22.8 dB (−34.8 before F5) |

## Known gaps (not addressed)

- **The 2 kHz band is about 4.5 dB high** (−14.9 vs −19.4 dB). Glides account for only ~2 dB of it: with no glide at all it is still −14.5 dB. The rest comes from the front-vowel F2s (IH, IY, EH) and was not fitted. 25% depth fitted slightly better (2.0 dB) but would flatten the glides that made the words clearer.
- **Arrangement and tempo differ.** The reference sings for about 51 s against our 47 s. Our melody and harmony were composed from memory. Timing was not fitted.
- **The language of the reference** wasn't verified.
