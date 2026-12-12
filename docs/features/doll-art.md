# Feature: doll art v2

**Goal:** more detailed dolls that line up in the grid, using single-width Unicode (box drawing, block elements).

## Acceptance criteria
1. Every doll is 7 rows x 11 columns; the `o o` eye slot is on row 3 at columns 4-6 and the `M` mouth slot on row 4, column 5, for all eight dolls.
2. Characters are limited to printable ASCII, box drawing (U+2500-257F) and block elements (U+2580-259F), plus `·`.
3. `drawDoll` maps mouth codes: `O`→`O`, `o`→`o`, `-`→`─`, `=`→`═`, `.`→`·`, anything else unchanged. Muted dolls show `─ ─` eyes and a blank mouth.
4. Page: art uses `"Cascadia Mono", Consolas, "DejaVu Sans Mono", Menlo, monospace`, line-height 1.15, and each doll cell is centred.
5. Designs as approved in chat on 2026-12-12 (each doll keeps its original motif).

## Out of scope
Animation beyond the mouth, colour per doll, layout of controls.
