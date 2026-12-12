import { describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { parseMidi } from '../src/midi';

const CLI = resolve('tools/song.ts');
const FIX = resolve('tests/fixtures/mini.song.json');
const run = (input: string, out: string) =>
  spawnSync('npx', ['tsx', CLI, input, out], { encoding: 'utf8', shell: false });

describe('song CLI', () => {
  it('test_cli_writes (output dir with spaces)', () => {
    const out = join(mkdtempSync(join(tmpdir(), 'song cli ')), 'out dir');
    const r = run(FIX, out);
    expect(r.status).toBe(0);
    const song = parseMidi(new Uint8Array(readFileSync(join(out, 'mini.mid'))));
    expect(song.tracks[0].name).toBe('Soprano');
    expect(song.tracks[0].notes).toHaveLength(4);
    for (const n of song.tracks[0].notes) expect(n.phonemes.length).toBeGreaterThan(0);
    expect(readFileSync(join(out, 'mini.lyrics.txt'), 'utf8')).toContain('S: All peo-ple that');
    expect(r.stdout).toContain('<option value="mini.mid">');
  }, 60000);

  it('test_cli_bad', () => {
    const dir = mkdtempSync(join(tmpdir(), 'song bad '));
    const bad = join(dir, 'bad.song.json');
    writeFileSync(bad, JSON.stringify({ title: 'B', lang: 'en', bpm: 60, parts: { S: { notes: [[60, 1], [62, 1], [64, 1]], lyrics: 'a b' } } }));
    const out = join(dir, 'out');
    const r = run(bad, out);
    expect(r.status).not.toBe(0);
    expect(r.stderr).toContain('2 syllables for 3 notes');
    expect(existsSync(out)).toBe(false);
    expect(readdirSync(dir)).toEqual(['bad.song.json']);
  }, 60000);

  it("S+T only with tenor lyrics, escaped option", () => {
    const dir = mkdtempSync(join(tmpdir(), "song st "));
    const f = join(dir, "st.song.json");
    writeFileSync(f, JSON.stringify({ title: "A<b>\"", lang: "en", bpm: 60, parts: { S: { notes: [[60, 1], [62, 1]], lyrics: "a, b" }, T: { notes: [[50, 1], [50, 1]], lyrics: "la la" } } }));
    const r = run(f, join(dir, "out"));
    expect(r.stderr).toBe("");
    expect(r.status).toBe(0);
    expect(r.stdout).toContain("A&lt;b>&quot; (EN)");
  }, 60000);

  it('test_cli_override', () => {
    const dir = mkdtempSync(join(tmpdir(), 'song ov '));
    const first = (phonemes?: Record<string, string>) => {
      const f = join(dir, `ov${phonemes ? 1 : 0}.song.json`);
      writeFileSync(f, JSON.stringify({ title: 'O', lang: 'en', bpm: 60, parts: { S: { notes: [[60, 1]], lyrics: 'ALL' } }, ...(phonemes && { phonemes }) }));
      const r = run(f, join(dir, 'out'));
      expect(r.stderr).toBe('');
      return parseMidi(new Uint8Array(readFileSync(join(dir, 'out', `ov${phonemes ? 1 : 0}.mid`)))).tracks[0].notes[0].phonemes;
    };
    expect(first()).not.toEqual(['AA', 'L']);
    expect(first({ all: 'AA L' })).toEqual(['AA', 'L']);
  }, 60000);
});
