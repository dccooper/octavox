// Offline song tool: converts a .song.json (see docs/song-format.md) to songs/NAME.mid + NAME.lyrics.txt.
// Usage: npx tsx tools/song.ts IN.song.json OUTDIR
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { writeMidi } from '../src/midi';
import { overrideFn, parseSongJson, songJsonLyrics, songJsonToSong } from './songjson';
import { applyLyrics, phonemizeWord } from './phonemize';

function main(): void {
  const [input, outDir] = process.argv.slice(2);
  if (!input || !outDir || process.argv.length !== 4) {
    process.stderr.write('usage: song.ts IN.song.json OUTDIR\n');
    process.exit(2);
  }
  try {
    const sj = parseSongJson(readFileSync(input, 'utf8'));
    const lyrics = songJsonLyrics(sj);
    const song = applyLyrics(songJsonToSong(sj), lyrics, overrideFn(sj, (w, n) => phonemizeWord(w, sj.lang, n)));
    const mid = Buffer.from(writeMidi(song)); // everything is built before any file is written
    const name = basename(input).replace(/\.song\.json$|\.json$/i, '');
    mkdirSync(outDir, { recursive: true });
    writeFileSync(join(outDir, `${name}.mid`), mid);
    writeFileSync(join(outDir, `${name}.lyrics.txt`), lyrics, 'utf8');
    const esc = (x: string) => x.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
    process.stdout.write(`<option value="${esc(name)}.mid">${esc(sj.title)} (${esc(sj.lang.toUpperCase())})</option>\n`);
  } catch (e) {
    process.stderr.write(`song: ${(e as Error).message}\n`);
    process.exit(1);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
