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
| Diagonal F2 glides of about 0.2 s inside "si-lent", "night", "ho-ly" | Diphthongs (AY, AW, EY, OW, OY) glide from 35% of the vowel | `diphthongs` tests, `formantsAt` |
| Straight tone first; vibrato only on long notes, about 1 s in | Vibrato starts at 0.6 s and fades in over 0.5 s | `vibrato` tests |
| Consonants are dark gaps with faint ticks, not hiss | Frication and aspiration noise lowered a further 12 dB | fricative test floor lowered to "present but faint" |
| Short silences before consonant-onset syllables (detached singing) | Notes followed by a consonant-onset note end 40 ms early | `articulation gaps` tests |
| One shared timbre across the voices | `formantScale` 1 for every doll | `choir.test.ts` |

## Result

| Metric | Reference | Before (crisp-half) | Now |
|---|---|---|---|
| Energy above 5.5 kHz | −53 dB | −19 dB | −74 dB |
| Level spread (10–90%) | 10.3 dB | 7.2 dB | 10.1 dB |
| Band error, 160–5000 Hz (RMS) | — | ~6 dB | ~3.9 dB |

## Known gaps (not addressed)

- **The 4 kHz band is about 10 dB low.** The reference has resonances at 3.5–4.3 kHz that a 4-formant voice doesn't produce. Fixing it would mean a 5th formant or raising F4.
- **The 2 kHz band is about 7 dB high**, from the diphthong end targets. Glide targets could be softened.
- **Arrangement and tempo differ.** The reference sings for about 51 s against our 47 s. Our melody and harmony were composed from memory. Timing was not fitted.
- **The language of the reference** wasn't verified.
