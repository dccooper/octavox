# Feature: cassette-futurism UI

**Goal:** the page reads as an 80s speech-synth unit (user direction 2026-12-12: "lo-fi cassette futurism… eighties speech synthesizer").

## Acceptance criteria
1. Putty casing, rust/amber stripe band, speaker grille, dark control deck with chunky keys.
2. Each doll sings in an aqua VFD window (glow + scanlines); the current syllable shows in amber.
3. LEDs: Play lit while playing; Lo-fi lit when on; each doll's LED lit while it is singing.
4. Transport: segmented progress bar and `m:ss / m:ss` readout (`formatTime`, tested).
5. Keyboard: dolls are focusable buttons (Enter mute, Shift+Enter solo), visible focus; 2 columns under 760 px; no motion beyond key press, off with reduced motion.
6. Fonts are local only (Eurostile/Microgramma/Bahnschrift stack); no network fonts.

## Out of scope
Seeking, new controls, colour themes.
