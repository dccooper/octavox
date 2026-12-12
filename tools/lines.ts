// Offline score tool: prints the line inventory of a MusicXML/ABC score, or maps lines to S/A/T/B as a .song.json.
// Usage: npx tsx tools/lines.ts IN [--map S=id,A=id,T=id,B=id] [--transpose N] [--lang L]
import { readFileSync } from 'node:fs';

// ponytail: old ABC collections (Open Hymnal) are Latin-1; fall back when the bytes are not valid UTF-8
const decode = (b: Buffer) => { const t = b.toString('utf8'); return t.includes('\uFFFD') ? b.toString('latin1') : t; };
import { basename, extname } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Lines } from './score';
import type { SongJson } from './songjson';

type Part = 'S' | 'A' | 'T' | 'B';
const PARTS: Part[] = ['S', 'A', 'T', 'B'];
const PREVIEW = 40;
const sounding = (l: Lines['lines'][number]) => l.notes.filter(([p]) => p > 0);
const syllables = (lyrics: string) => lyrics.split(/[\s-]+/).filter((t) => t && t !== '_').length;

export function inventory(l: Lines): string {
  const out = [`${l.title}  ${l.composer}  bpm ${l.bpm}`];
  for (const x of l.lines) {
    const ps = sounding(x).map(([p]) => p);
    const range = ps.length ? `${Math.min(...ps)}-${Math.max(...ps)}` : '-';
    out.push(`${x.id}  ${x.name}  range ${range}  notes ${ps.length}  syllables ${syllables(x.lyrics)}  ${x.lyrics.slice(0, PREVIEW)}`);
  }
  return out.join('\n');
}

export function linesToSongJson(l: Lines, map: Partial<Record<Part, string>>, opts: { transpose?: number; lang?: string } = {}): SongJson {
  if (!map.S) throw new Error('S part is required');
  const chosen = PARTS.filter((p) => map[p]).map((p) => {
    const x = l.lines.find((y) => y.id === map[p]);
    if (!x) throw new Error(`unknown line ${map[p]}`);
    return [p, x] as const;
  });
  // shared leading rest, removed from every part
  const lead = (notes: [number, number][]) => { let b = 0; for (const [p, d] of notes) { if (p) break; b += d; } return b; };
  const trim = Math.min(...chosen.map(([, x]) => lead(x.notes)));
  const shift = opts.transpose ?? 0;
  const parts: SongJson['parts'] = {};
  for (const [p, x] of chosen) {
    let cut = trim;
    const notes: [number, number][] = [];
    for (const [pitch, d] of x.notes) {
      if (cut > 0 && !pitch) { const k = Math.min(cut, d); cut -= k; if (d - k > 1e-9) notes.push([0, d - k]); continue; }
      notes.push([pitch ? pitch + shift : 0, d]);
    }
    parts[p] = x.lyrics ? { notes, lyrics: x.lyrics } : { notes };
  }
  return { title: l.title, lang: opts.lang ?? 'en', bpm: l.bpm, parts };
}

type Reader = (file: string) => Lines | Promise<Lines>;

// the real readers are loaded lazily so a missing one only fails its own format
async function realReader(file: string): Promise<Lines> {
  const ext = extname(file).toLowerCase();
  const load = (m: string) => import(m);
  if (ext === '.abc') return (await load('./abc')).readAbc(decode(readFileSync(file)));
  if (['.musicxml', '.xml', '.mxl'].includes(ext)) return (await load('./musicxml')).readMusicXml(new Uint8Array(readFileSync(file)));
  throw new Error(`unknown score type ${ext}`);
}

export async function main(argv: string[], read?: Reader): Promise<string> {
  const [input, ...rest] = argv;
  if (!input) throw new Error('usage: lines.ts IN [--map S=id,...] [--transpose N] [--lang L]');
  const ext = extname(input).toLowerCase();
  if (!read && !['.abc', '.musicxml', '.xml', '.mxl'].includes(ext)) throw new Error(`unknown score type ${ext}`);
  let map: Partial<Record<Part, string>> | undefined;
  const opts: { transpose?: number; lang?: string } = {};
  for (let i = 0; i < rest.length; i++) {
    const v = rest[i + 1];
    if (rest[i] === '--map') {
      map = {};
      for (const e of (v ?? '').split(',').filter(Boolean)) {
        const [k, ...id] = e.split('=');
        if (!id.length || !id.join('=') || !PARTS.includes(k as Part)) throw new Error(`bad --map entry ${e}`);
        map[k as Part] = id.join('=');
      }
      i++;
    } else if (rest[i] === '--transpose') { opts.transpose = Number(v); i++; }
    else if (rest[i] === '--lang') { opts.lang = v; i++; }
    else throw new Error(`unknown option ${rest[i]}`);
  }
  const l = await (read ?? realReader)(input);
  const text = map
    ? JSON.stringify(linesToSongJson({ ...l, title: l.title || basename(input, extname(input)) }, map, opts), null, 2) + '\n'
    : inventory(l) + '\n';
  process.stdout.write(text);
  return text;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).catch((e) => { process.stderr.write(`lines: ${(e as Error).message}\n`); process.exit(1); });
}
