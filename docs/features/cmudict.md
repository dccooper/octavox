# Feature: Dictionary pronunciation for English (CMUdict)

> **Status**: Complete pending A/B listen
> **Date**: 2026-10-19
> **Branch**: `feature/cmudict`

## Goal

Sung English words should use their usual pronunciation. The user's verdict: "the sound is right … it just gets some of the actual phonemes wrong."

## Research (2026-10-19)

All 3,540 English lyric tokens (419 distinct words) were compared with CMUdict. The current pipeline (espeak-ng `en`, which is British, then IPA, then codes) differs on 37% of tokens. espeak `en-us` differs on 19%. The causes:

| Cause | Example | Sung now | Wanted |
|---|---|---|---|
| IPA `a` (British "cat" vowel) mapped to AA | and, as, that, banish | "ahnd" | AE |
| Words phonemized in isolation, so they get their emphatic form | a | "ay" | AH |
| British espeak drops R; its "air" and "ear" vowels became glides | fair, here, never | "fay-uh" | F EH R |
| `ɒ` mapped to AO | of, god, sorrow | "gawd" | G AA D |
| en-us `ᵻ` unknown, so the vowel is silently dropped | delight, roses | "dlight" | D IH L AY T |
| en-us flap `ɾ` mapped to R | beauty, scatter | "byoo-ree" | B Y UW T IY |

Options considered:
1. Patch the espeak path.
2. CMUdict first, espeak fallback (chosen).
3. A neural G2P model such as g2p_en or DeepPhonemizer. It needs Python and torch, and helps only the 1.4% of words missing from the dictionary.

**Decision (user, 2026-10-19):** American pronunciation, using CMUdict with an espeak fallback. Judge a softer final R by ear later.

## Acceptance Criteria

- [x] English words (`--lang en` or `en-*`) are looked up in CMUdict, with stress digits stripped. Tested: `and` gives AE N D, `a` gives AH, `fair` gives F EH R, `god` gives G AA D, `delight` gives D IH L AY T.
- [x] A word with several pronunciations uses the first variant whose vowel count matches the lyric's syllable count. Tested: `our` sung as 1 syllable gives AW R, `our` as 2 syllables gives AW ER.
- [x] Sung-form overrides take precedence over the dictionary: `and` gives AE N D (the dictionary's first entry is the weak AH N D), plus four archaic words (see notes).
- [x] Words missing from CMUdict fall back to espeak `en-us`. Tested: `o'er` is phonemized through espeak.
- [x] `ᵻ` maps to IH for every language. Tested: `ɹᵻdʒˈɔɪs` gives R IH JH OY S.
- [x] In the English fallback, the flap `ɾ` maps to T. Tested: `bjˈuːɾi` gives B Y UW T IY. Other languages keep `ɾ` as R.
- [x] Re-phonemizing the corpus: at least 95% of English tokens match CMUdict, the overrides, or the syllable-count rule.
- [x] Every English song is rebuilt, and songs in other languages stay byte-identical.
- [x] Lyric typos found by the research are fixed: "Emman uel", "Isra el", "Mes siah's", "thangelic", "elybowers", "bannish".
- [ ] A/B renders (old and new) of 3 songs are produced for a listen.

## Out of Scope

- A British or choral accent, and R-softening rules.
- Using CMUdict stress for musical accents.
- A neural G2P model.
- Languages other than English.

## Dependencies

CMUdict (BSD-2-Clause, CMU), vendored as `tools/cmudict.dict` with its licence in `tools/cmudict.LICENSE`. It's used only by the offline lyrics tool; the player doesn't load it. User approved on 2026-10-19.

## Implementation Notes

- `phonemizeWord(word, lang, syllables?)` in `tools/phonemize.ts`. `applyLyrics` passes each token's hyphen-part count as `syllables`.
- The `SUNG` overrides also cover archaic words that espeak gets wrong: heav'nly, e'en, eventide, th'angelic. The lyric "than-gel-ic" is now written "th'an-gel-ic".
- **Corpus:** 99.0% of the 3,534 English tokens come from the dictionary or an override. The other 36 go through espeak en-us (o'er, destruction's, warrior's, gather'd, shineth and similar), and those were checked by eye.
- **Lyric fixes:** joined split words (cat-_-tle, lit-_-tle, Da-_-vid's, cre-_-a-tion's, Mes-_-si-ah's, Is-ra-_-el, Em-man-_-u-el, ban-_-ish), plus two lines where the source's lyric events were missing a syllable. "nev-er-_ part" and "E-ly-sian bowers" are best guesses.
- **Rebuild:** 42 imported songs. English songs changed where their phonemes did (Ho Ho Ho did not), and non-English songs are byte-identical. In the soprano part, 5 of 46 syllables changed in Silent Night, 17 of 76 in Hark the Herald, and 19 of 56 in Banish Sorrow.
