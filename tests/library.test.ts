import { it, expect } from 'vitest';
import { renderLibrary, groupOf, type Group } from '../src/library';

const G: Group[] = [
  { label: 'Holiday', songs: [{ file: 'a.mid', title: 'Silent Night (EN)' }, { file: 'b.mid', title: 'Joy & Peace' }] },
  { label: 'Hymns & chorales', songs: [{ file: 'c.mid', title: 'Abide' }] },
];

it('test_keys_show_counts_and_active_state', () => {
  const html = renderLibrary(G, 'Holiday', 'a.mid');
  expect(html).toMatch(/<button[^>]*data-cat="0"[^>]*aria-pressed="true"[^>]*>Holiday <span class="n">2<\/span>/);
  expect(html).toMatch(/data-cat="1"[^>]*aria-pressed="false"[^>]*>Hymns &amp; chorales <span class="n">1<\/span>/);
});

it('test_list_only_has_active_category_and_marks_current', () => {
  const html = renderLibrary(G, 'Holiday', 'a.mid');
  expect(html).toMatch(/data-file="a.mid" aria-current="true">Silent Night \(EN\)/);
  expect(html).toContain('data-file="b.mid">Joy &amp; Peace');
  expect(html).not.toContain('c.mid');
});

it('test_group_of_file', () => {
  expect(groupOf(G, 'c.mid')).toBe('Hymns & chorales');
  expect(groupOf(G, 'zzz.mid')).toBe('Holiday');
});
