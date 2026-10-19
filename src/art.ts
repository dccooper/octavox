// ASCII doll art. Each doll has exactly one 'o o' eye slot and one 'M' mouth slot.
// All lines of a doll share the same width.
export const ART: Record<string, string[]> = {
  Boulder: [
    ' _______ ',
    '|  o o  |',
    '|   M   |',
    '|_______|',
    ' /|   |\\ ',
  ],
  Fennimore: [
    '   ___   ',
    '  _|_|_  ',
    '  (o o)@ ',
    '   (M)   ',
    '  /| |\\  ',
  ],
  Quill: [
    '  \\|/|/  ',
    ' ( o o ) ',
    '  ( M )  ',
    '   /|\\   ',
    '   / \\   ',
  ],
  Marguerite: [
    ' @     @ ',
    '  ( o o )',
    '   ( M ) ',
    '  /|   |\\',
    '   /   \\ ',
  ],
  Juniper: [
    '   /\\    ',
    '  /__\\   ',
    ' ( o o ) ',
    '  ( M )  ',
    '   /|\\   ',
  ],
  Wren: [
    '   ~v~   ',
    ' ( o o ) ',
    '<( M )>  ',
    '   / \\   ',
  ],
  Clementine: [
    '    ,@   ',
    '   .--.  ',
    '  ( o o )',
    '   ( M ) ',
    '    ||   ',
  ],
  Tinsel: [
    '    *    ',
    '    |    ',
    ' ( o o ) ',
    '  ( M )  ',
    '   /\\    ',
  ],
};

export function drawDoll(name: string, mouth: string, muted: boolean): string {
  const lines = Object.prototype.hasOwnProperty.call(ART, name) ? ART[name] : undefined;
  if (!lines) {
    throw new Error('unknown doll');
  }
  const eyes = muted ? '- -' : 'o o';
  const glyph = muted ? ' ' : mouth;
  return lines
    .map((line) => line.split('o o').join(eyes).split('M').join(glyph))
    .join('\n');
}
