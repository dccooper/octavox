# Tuning log

Newest first. Each entry: the hypothesis, the change, the measure JSON before and after (Silent Night against `choir_sample_silent_night.wav`), the verdict, and where the A/B WAVs are.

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
