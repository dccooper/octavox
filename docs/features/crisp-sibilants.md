# Feature: crisp sibilants

**Goal:** S, Z, T and D are clearly audible, so words like "silent" read through the melisma.

**Evidence (2026-12-12):** on the Silent Night soprano line our sibilants sat at -38 dB vs vowels with
energy centred at 3.9 kHz (the 4.4 kHz lofi low-pass removes most of the 5.5 kHz S band). Chimera: -20 dB,
6.2 kHz. User A/B picked variant B (louder + bypass lofi low-pass) at "a hair" less than +15 dB.

## Acceptance criteria
1. Phonemes S, Z, T, D carry `crisp: true`.
2. Crisp frication is boosted by `CRISP_GAIN` = +13 dB and is mixed in after the lofi stage (it skips the
   4.4 kHz low-pass, the reverb and the soft clip). Vowels and other consonants are unchanged.
3. Test: a lofi render of [S, AA] has S-segment level within -20..-8 dB of the vowel, and more than 30%
   of the S-segment energy above 5 kHz.

## Out of scope
SH, CH, JH, F, TH levels; vowel or stop-timing changes.
