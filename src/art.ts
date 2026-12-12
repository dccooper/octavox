// Doll art (docs/features/doll-art.md): 7 rows x 11 columns, single-width Unicode only (box drawing,
// block elements). Eyes 'o o' on row 3, cols 4-6; mouth 'M' on row 4, col 5 for every doll.
export const ART: Record<string, string[]> = {
  Boulder: [
    '           ',
    ' ┌───────┐ ',
    ' │       │ ',
    ' │  o o  │ ',
    ' │   M   │ ',
    ' └┬─────┬┘ ',
    '  ▀     ▀  ',
  ],
  Fennimore: [
    '   ┌───┐   ',
    '  ─┴───┴─  ',
    '  ╭─────╮  ',
    '  │ o o │@ ',
    '  │  M  │  ',
    '  ╰─┬─┬─╯  ',
    '    ╨ ╨    ',
  ],
  Quill: [
    '           ',
    '   ╲╲│╱╱   ',
    '  ╭─────╮  ',
    '  │ o o │  ',
    '  │  M  │  ',
    '  ╰──┬──╯  ',
    '    ╱│╲    ',
  ],
  Marguerite: [
    '           ',
    '           ',
    ' @╭─────╮@ ',
    '  │ o o │  ',
    '  │  M  │  ',
    '  ╰─────╯  ',
    '   ╱▀▀▀╲   ',
  ],
  Juniper: [
    '     ▄     ',
    '   ▄███▄   ',
    '  ╭▀▀▀▀▀╮  ',
    '  │ o o │  ',
    '  │  M  │  ',
    '  ╰──┬──╯  ',
    '   ╱ │ ╲   ',
  ],
  Wren: [
    '           ',
    '    ~v~    ',
    '  ╭─────╮  ',
    '  │ o o │  ',
    ' <│  M  │> ',
    '  ╰─────╯  ',
    '    ╱ ╲    ',
  ],
  Clementine: [
    '           ',
    '     ╭@    ',
    '  ╭──┴──╮  ',
    '  │ o o │  ',
    '  │  M  │  ',
    '  ╰──┬──╯  ',
    '     ║     ',
  ],
  Tinsel: [
    '     *     ',
    '     │     ',
    '  ╭──┴──╮  ',
    '  │ o o │  ',
    '  │  M  │  ',
    '  ╰─────╯  ',
    '    ╨ ╨    ',
  ],
};

const MOUTH: Record<string, string> = { '-': '─', '=': '═', '.': '·' };

export function drawDoll(name: string, mouth: string, muted: boolean): string {
  const lines = Object.prototype.hasOwnProperty.call(ART, name) ? ART[name] : undefined;
  if (!lines) {
    throw new Error('unknown doll');
  }
  const eyes = muted ? '─ ─' : 'o o';
  const glyph = muted ? ' ' : MOUTH[mouth] ?? mouth;
  return lines
    .map((line) => line.split('o o').join(eyes).split('M').join(glyph))
    .join('\n');
}

/** Rows of single characters: the UI puts each in its own 1ch cell, so rows align even when a fallback font draws the box glyphs. */
export function artCells(text: string): string[][] {
  return text.split('\n').map((row) => [...row]);
}
