import { readFileSync } from 'node:fs';
import { it, expect } from 'vitest';

const INDEX = readFileSync('index.html', 'utf8');
const select = INDEX.match(/<select id="song"[^>]*>([\s\S]*?)<\/select>/)![1];
const LABELS = ['Holiday', 'Hymns &amp; chorales', 'Bach chorales', 'Opera &amp; stage', 'Barbershop', 'Folk &amp; part-songs'];

it('test_every_song_option_is_in_a_known_optgroup', () => {
  const groups = [...select.matchAll(/<optgroup label="([^"]+)">([\s\S]*?)<\/optgroup>/g)];
  expect(groups.length).toBeGreaterThan(0);
  for (const [, label] of groups) expect(LABELS).toContain(label);
  const grouped = groups.reduce((n, g) => n + (g[2].match(/<option /g)?.length ?? 0), 0);
  expect(grouped).toBe(select.match(/<option /g)!.length);
});

it('test_song_fetch_is_base_relative', () => {
  const ui = readFileSync('src/ui.ts', 'utf8');
  expect(ui).not.toMatch(/fetch\(`\//);
  expect(ui).toContain('import.meta.env.BASE_URL');
});
