import { describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { readAbc } from '../tools/abc';
import { readMusicXml } from '../tools/musicxml';
import { linesToSongJson } from '../tools/lines';
import { overrideFn, parseSongJson, songJsonToSong } from '../tools/songjson';
import { applyLyrics, phonemizeWord } from '../tools/phonemize';

const ABC = 'tests/fixtures/round.abc';
const XML = 'tests/fixtures/round.musicxml';
const viaAbc = () => linesToSongJson(readAbc(readFileSync(ABC, 'utf8')), { S: 'S', A: 'A' }, { lang: 'fr' });
const viaXml = () => linesToSongJson(readMusicXml(new Uint8Array(readFileSync(XML))), { S: 'P1/1', A: 'P2/1' }, { lang: 'fr' });

describe('import end to end', () => {
  it('test_e2e_abc', () => {
    const sj = parseSongJson(JSON.stringify(viaAbc()));
    expect(sj.lang).toBe('fr');
    const song = songJsonToSong(sj);
    const lyrics = `S: ${sj.parts.S!.lyrics}\nA: ${sj.parts.A!.lyrics}\n`;
    const out = applyLyrics(song, lyrics, overrideFn(sj, (w, n) => phonemizeWord(w, sj.lang, n)));
    expect(out.tracks).toHaveLength(2);
    expect(out.tracks[0].notes).toHaveLength(32);
    for (const n of out.tracks[0].notes) expect(n.phonemes.length).toBeGreaterThan(0);
  }, 60000);

  it('test_e2e_musicxml', () => {
    const a = viaAbc(), x = viaXml();
    expect(x.parts.S).toEqual(a.parts.S);
    expect(x.parts.A!.lyrics).toBe(a.parts.A!.lyrics);
    parseSongJson(JSON.stringify(x));
  });

  it('test_cli_runs', () => {
    const r = spawnSync('npx', ['tsx', 'tools/lines.ts', ABC], { encoding: 'utf8' });
    expect(r.status).toBe(0);
    expect(r.stdout).toMatch(/^S {2}Soprano/m);
    expect(r.stdout).toMatch(/^A {2}Alto/m);
  }, 60000);
});
