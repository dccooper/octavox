# Feature: Crisp consonants

> **Status**: Complete pending A/B listen (approved 2026-10-19)
> **Date**: 2026-10-19
> **Branch**: `feature/crisp-consonants`
> **Relates to phase**: Phase 1 follow-up (A/B listening feedback)

## Goal

Make the lyrics more intelligible by sharpening consonants, without changing the vowels, tone, or overall sound. The user's A/B verdict: "the vowels, tone and overall sound is there; the words need to be crisper."

## Diagnosis (from `src/synth.ts` / `src/phonemes.ts`)

1. **Stops are fake.** P/T/K/B/D/G are 50 ms of steady filtered noise. There's no closure silence, no burst, and no aspiration, so "T" sounds like a short "sh". The silence-then-pop pattern is the main cue that makes stops sound crisp, and it's missing.
2. **Every consonant's noise goes through the same filters.** Noise only excites F3/F4, and the P/T/K values are nearly identical (2300–2600 / 3400–3500 Hz), so stops can't be told apart by where they're made in the mouth (lips, tongue tip, back of the tongue).
3. **The voice AGC erases consonant dips.** The 60 ms automatic gain control (added in review to even out vowel loudness) pulls nasals, L, and voiced closures back up to vowel level. After a silent closure its gain is maxed (×10), so the next vowel starts with a loud blip that smears the onset.
4. **The note attack fades the first consonant.** The 20 ms attack ramp applies to everything, so a word-initial S or T is faded in instead of starting sharply.
5. **Nasals and liquids are too loud and too bright.** They sit only 6 dB below vowels and use vowel-like upper formants, with no nasal "murmur" (energy concentrated low, around 250 Hz).

## Acceptance Criteria

All are checked by tests in `tests/synth.test.ts` with lofi off unless stated. dB values are relative to the steady vowel RMS.

- [x] **Closure:** in `AA P AA`, `AA T AA` and `AA K AA` within one note, the closure has RMS ≤ −30 dB, lasting at least 30 ms.
- [x] **Burst by place:** the 15 ms after each closure has a spectral centroid ordered P < K < T, with T at least 1.5× P.
- [x] **Aspiration (voice onset time):** after T/P/K, the first 20 ms of the following vowel has little periodicity (autocorrelation peak < 0.5). After D/B/G, voicing starts within 10 ms (peak > 0.5).
- [x] **No onset blip:** the vowel peak in the first 30 ms after a consonant is ≤ 1.2× the steady vowel peak.
- [x] **Nasal dip:** in `AA N AA`, the N has RMS between −20 and −8 dB, and a spectral centroid below 1000 Hz.
- [x] **Sharp onset:** a word-initial S has first-10 ms RMS ≥ 70% of its mid-segment RMS.
- [x] **Lofi is 8-bit:** quantization step is 1/128.
- [x] **Lofi keeps the cues:** with lofi on, the closure is still ≤ −30 dB, and the burst centroid order still holds.
- [x] All existing tests still pass, including vowel loudness within 6 dB, click limits, and the speed checks (180 s voice in under 0.6 s).
- [ ] The Silent Night WAV is regenerated for a manual A/B listen.

## Technical Approach

- **Stops get three phases** within their segment: closure (about 60% of the duration, silence for voiceless stops, a quiet low "voice bar" for voiced ones), then a burst (about 8 ms of noise through a place-specific band filter), then aspiration for P/T/K (about 30 ms of noise through the next vowel's formants). The phase lengths go in the phoneme table as `closure` and `burst` fields, with `aspirated: boolean`.
- **Each consonant gets a frication band** (centre and width, e.g. S 5500/2000, SH 3200/1500, F/TH broad and quiet, T 4000, K 2000, P 800). This replaces the F3/F4-only noise path with one band-pass filter per consonant.
- **The AGC only acts during vowels.** Its gain freezes across consonant segments, and starts from the last vowel's value. Consonant levels come from the phoneme table (nasals about −12 dB, L/R/W/Y about −6 dB).
- **The note attack applies only to voicing.** Noise and bursts start at full level.
- **Nasals get a murmur.** F1 is about 250 Hz with weaker higher formants (a per-phoneme formant gain), so the "voiced and dark" quality marks them as nasals.
- **The `PhonemeSpec` type gains optional fields** (`band`, `closure`, `aspirated`, `level`). Existing callers are unaffected. `types.ts`, `phonemes.ts` and `synth.ts` change; nothing else.

## Dependencies

None new.

## Out of Scope

- Moving word-initial consonants earlier so the vowel lands on the beat (a singing technique; could follow if timing still feels late).
- Changing the lofi sample-rate reduction (sample-and-hold stays).
- Lyric and phoneme fixes in the songs, the espeak mapping, and full diphthong glides (AY, OY).

## Decision

Lofi bit depth goes from 6 to 8 bits (user's choice "b", 2026-10-19). The sample-and-hold every 2nd sample stays.

## Implementation Notes

- Stop duration went from 0.05 to 0.07 s to fit closure (65%), burst (8 ms) and release frication. Four `tests/phonemes.test.ts` expectations were updated to match (stop dur, plus timings derived from it).
- The old F3/F4 noise path and its loudness analysis were deleted. Every consonant now has a `band` (RBJ band-pass, normalized to unit noise power). Specs without a band fall back to the F3/F4 midpoint.
- Measured with lofi off, relative to the vowel:
  - Voiceless closures: about -73 dB.
  - Voiced-stop voice bar: about -29 dB.
  - Burst centroids: P 2.0 kHz, K 2.6 kHz, T 4.6 kHz.
  - N and M: -14 dB, centroid about 290 Hz.
  - S 5.5 kHz and SH 3.5 kHz, both at -10 dB. F is quieter (-17 dB).
- Acceptance tests live in `tests/consonants.test.ts` and use the real phoneme table (no mock).
- Silent Night renders all 8 voices in about 0.8 s.
