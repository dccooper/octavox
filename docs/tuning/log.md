# Tuning log

Newest first. Each entry: the hypothesis, the change, the measure JSON before and after (Silent Night against `choir_sample_silent_night.wav`), the verdict, and where the A/B WAVs are.

## 2026-12-12: Crisp sibilants (kept by ear, deliberate exception to the rms rule)

**Hypothesis:** "silent" is unclear through the melisma because S/T are too quiet (soprano line: −38 dB vs vowels; Chimera −20 dB) and the 5.5 kHz S band is cut by the 4.4 kHz lofi low-pass (centroid 3.9 kHz; Chimera 6.2 kHz).

**Variants** (S Z T D noise only): A +15 dB through lofi (−16 dB vs vowels); B +15 dB mixed after lofi (−13 dB). User picked B "backed off a hair": shipped at +13 dB after lofi (−15 dB). Spec: `docs/features/crisp-sibilants.md`.

| | before | after |
|---|---|---|
| rms, 16 bands (dB) | 2.60 | 4.74 |
| rms, 160 Hz–4 kHz (15 bands) | 2.66 | 2.66 |
| 5 kHz band, ours (ref −50.18) | −50.98 | −34.33 |
| above5k, ours (ref −53.29) | −74 | −34.58 |
| peak | 0.45 | 0.45 |

**Verdict:** kept. The whole rms rise is the top band, where the Choir reference has nothing; below 5 kHz the error is unchanged. The user's ear overrules the reference here (intelligibility over matching the Choir's band-limit). Future runs: compare the 15-band rms, or treat 4.74 as the new baseline.

**WAVs:** `scratchpad/sib/soprano-{before,A,B,final}.wav`, `choir-{before,A,B,final}.wav`.

## 2026-12-12: Vowel F1/F2 from Hillenbrand 1995 (rejected)

**Hypothesis:** our vowel F1/F2 are Peterson & Barney 1952 values, and Chimera calibrates to Hillenbrand 1995 American male means. Our back vowels' F2 is about 17% low (AA, AO, and the AW/AY starts) and the close vowels' F1 about 20% low (IY, UW, the OY start). Raising back-vowel F2 should fill the 1 kHz (−6.5 dB) and 1.25 kHz (−3.9 dB) dips. F3/F4 and the glide targets are unchanged.

**Variants** (F1/F2 only, in `src/phonemes.ts`):
- A, all 7: AA 731/1337, AO 625/1010, IY 337/2225, UW 378/997, AW 725/1452, AY 725/1452, OY 625/1010
- B, back-vowel F2 only: AA 730/1337, AO 570/1010, AW 700/1452, AY 720/1452, OY 480/1010

| | before (3417808 + docs) | A | B |
|---|---|---|---|
| rms (dB) | 2.60 | 2.87 | 2.98 |
| err2k (dB) | −1.11 | +0.56 | −0.85 |
| above5k, ours (ref −53.29) | −74.15 | −75.06 | −74.23 |
| peak | 0.45 | 0.46 | 0.46 |

Per band, ours − ref (160 Hz … 5 kHz):
- before: +2.57 +1.68 +1.87 +4.16 −3.18 −1.98 +0.95 −0.11 −6.46 −3.85 +0.98 −1.11 +0.90 −1.60 +0.42 −0.80
- A: +0.80 +0.30 +0.63 +4.76 −2.85 −1.84 +1.00 −0.67 −6.60 −4.47 +4.18 +0.55 −2.14 −1.97 −1.34 −1.82
- B: +2.64 +1.76 +1.81 +4.16 −3.10 −2.00 +1.00 −0.91 −7.35 −4.48 +4.14 −0.85 +0.84 −1.55 +0.41 −0.82

**Verdict:** rejected. Neither variant meets the rule (≤ 2.70). The 1 kHz and 1.25 kHz dips didn't fill: they got slightly deeper. The raised F2s land higher than expected. 1452 Hz is inside the 1.6 kHz band (1425–1796 Hz), which went from +1.0 to +4.2 dB. The 1 kHz shortfall isn't a back-vowel F2 placement problem. Next candidates: the spectral tilt or F2 bandwidth between 800 and 1250 Hz, or the 315 Hz excess (+4.2), which pulls every relative level down. `src/phonemes.ts` is left at baseline. Tests at baseline: 508/508 passed, tsc clean.

**A/B** ("after" = variant A, for listening): `silent-night`, `soprano` (Tinsel, first 14 notes) and `vowels` (1 s at MIDI 57 with 0.3 s gaps: AA AO IY UW AW AY OY), each `-before.wav` and `-after.wav`, in the session scratchpad `vowel-exp/`.

## 2026-12-12: Ideas from Chimera (baseline entry)

**Change** (`docs/features/chimera-ideas.md`):
- per-consonant lengths (Klatt × 0.8)
- onset consonants sung before the beat, with `ARTIC` removed
- glottal open quotient falls with pitch: 0.633 at MIDI 48 → 0.487 at 72, so H1−H2 drops about 4 dB

**Hypothesis:** these are clarity and timing changes. The band spectrum should barely move.

| | before (be14677) | after (3417808) |
|---|---|---|
| rms (dB) | 2.62 | 2.60 |
| err2k (dB) | −2.24 | −1.11 |
| above5k, ours (ref −53.29) | −76.57 | −74.15 |
| peak | 0.56 | 0.45 |

Per band, ours − ref (160 Hz … 5 kHz):
- before: +1.58 +1.37 +2.22 +4.19 −3.26 −1.61 +0.71 −0.41 −5.93 −4.36 +0.25 −2.25 −0.27 −2.59 −0.91 −1.59
- after: +2.57 +1.68 +1.87 +4.16 −3.18 −1.98 +0.95 −0.11 −6.46 −3.85 +0.98 −1.11 +0.90 −1.60 +0.42 −0.80

**Verdict:** kept on the numbers (rms −0.02 dB, and the upper bands are closer). This is the new baseline: **rms 2.60 dB**. The largest remaining errors are 1 kHz (−6.5 dB), 1.25 kHz (−3.9) and 315 Hz (+4.2).

**A/B:** `silent-night`, `soprano` and `amazing-grace`, each `-before.wav` and `-after.wav`, in the session scratchpad.

**Next experiment:** vowel F1/F2 against Chimera's measured vowels (the deferred vowel step). The 1 kHz dip suggests the back vowels' F2 is the first place to look.
