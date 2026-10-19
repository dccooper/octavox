# Feature: Eight-part arrangements

> **Status**: Complete pending listen (2026-10-19)
> **Branch**: `feature/eight-part`
> **Relates to phase**: Phase 2 (SPEC: "true 8-part arrangements" was out of scope for Phase 1)

## Goal

Each of the 8 dolls sings its own line instead of doubling one of the four standard parts (soprano, alto, tenor, bass). This works for every song, including 4-part songs found later, and 8-track MIDIs are used as written.

## Decisions (user, 2026-10-19)

- Parts come from two sources: an **auto-split** of 4-part songs, plus **support for 8-track MIDIs**.
- New songs: free licenses only, words required, about 20 songs. These belong to the follow-up feature, not this one.

## Acceptance Criteria (`tests/choir.test.ts`)

- [x] **8 named tracks** go one per doll: "Soprano 1" to Tinsel, "Soprano 2" to Clementine, "Alto 1" to Wren, "Alto 2" to Juniper, "Tenor 1" to Marguerite, "Tenor 2" to Quill, "Bass 1" to Fennimore, "Bass 2" to Boulder.
  - Division names also match "S1", "S 2", "Soprano I/II", "Sopran II" and "B2".
- [x] **Auto-split, downward.** When a section (S, A or T) has a single line, the pair's upper doll (the one with the higher range top) sings it. The lower doll sings a different chord tone, 3–9 semitones below.
  - A chord tone is a pitch class sounding in any part at the note's start.
  - The lower doll's note is the one nearest its previous harmony note; on the first note, the highest candidate.
  - Fixture, C–G–C, S line 72/74/76: Clementine sings 67/67/67.
- [x] **Auto-split, upward (bass).** Boulder sings the bass line, so the lowest note of each chord is unchanged. Fennimore sings a chord tone 3–9 semitones above it, chosen the same way (lowest candidate on the first note).
  - Fixture, bass 48/55/48: Fennimore sings 52/59/55.
- [x] Split notes keep the line's start, duration and phonemes.
- [x] **Fallback.** With no other chord tone in range, the lower doll doubles the line, folded into its own range, which is the old behaviour. Every note stays inside its doll's range.
- [x] An empty section stays empty for both of its dolls.
- [x] All existing tests pass. The doubling expectations change to the new split, on purpose.

## Out of Scope

- Voice-leading rules, such as avoiding parallel fifths or octaves, or voices crossing.
- Composing new 8-part arrangements by hand.
- Any UI change. The dolls already render their own note lists.
- Finding new songs. That's the next feature.

## Implementation Notes

- `src/choir.ts`: `divisionOf` parses the division number, `harmonize` builds the second voice, and `allocate` pairs the dolls by part.
- On the three songs, every split voice differs from its partner on 100% of notes. In the opening C-major chord, 8 dolls now sing 6 distinct pitches (48 52 55 60 64 67), against 4 before.
- The remaining unisons are across pairs: Clementine and Wren both on 64, Juniper and Marguerite both on 60. A 3-note chord can't fill 8 voices without doubling somewhere.
