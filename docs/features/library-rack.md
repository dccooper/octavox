# Feature: library as a tape rack on the left (layout option A)

**Goal:** the player and all eight singers stay above the fold. The song library moves out of the page flow into a left-hand rack of cassette spines, with the song list below it. This was chosen from the A/B mockups in `mockups/` (option A).

## Acceptance criteria
- At 1440×860 the control deck and both rows of singers (their windows and names) are visible without scrolling.
- Wide screens (≥ 1100px): a two-column unit. On the left are the library rack and song list; on the right are the control deck and the singer grid. The header, stripe band and footer span both columns.
- Each category key looks like the spine of a cassette: a cream typewriter-type label with its own stripe colour (one per key, in category order), set in a dark shell. The count reads as tape length, e.g. `C-19`. The active spine slides out of the rack.
- The song list fills the rest of the rack's height and scrolls.
- Narrow screens (< 1100px) fall back to the stacked layout (rack above the deck); below 760px the keys sit in 2 columns.
- `library.ts` behaviour is unchanged (same markup, `aria-pressed`, `aria-current`, focus).

## Out of scope
- Options B–D, the drawer, and any change to the picker's behaviour.
