# PROJECT-LOG: Octavox

## Phase History

### Current Phase

**Phase 1 — Singing player** (started 2026-10-19)
- Goal: 3 songs (EN/DE/SV) sung with phoneme lyrics by 8 ASCII dolls, with mute/solo and WAV export. See SPEC.md.
- Spec came out of a grilling session on 2026-10-19. The firmware research brief is in `docs/`.

---

## Decision Log

| Date | Feature/Context | Decision | Rationale | Future Impact |
|------|----------------|----------|-----------|---------------|

---

## Lessons Learned

---

## Technical Debt Tracker

| Item | Why deferred | Risk if left unaddressed | Suggested phase to address |
|------|-------------|--------------------------|---------------------------|
| Full repertoire (20–26 songs) | v1 proves the pipeline with 3 | Low | Phase 2 |
| True 8-part arrangements | SATB doubling is good enough for v1 | Low | Phase 2 |
| Live MIDI input | Not needed; user doesn't use an OP-1 | Low | If ever wanted (needs AudioWorklet) |
