// Song library picker: category keys + tape list, built from select#song (docs/features/song-library-picker.md).
export interface Group { label: string; songs: { file: string; title: string }[] }

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

export function groupOf(groups: Group[], file: string): string {
  return (groups.find((g) => g.songs.some((s) => s.file === file)) ?? groups[0]).label;
}

export function renderLibrary(groups: Group[], active: string, selected: string): string {
  const keys = groups.map((g, i) =>
    `<button class="key" data-cat="${i}" aria-pressed="${g.label === active}">${esc(g.label)} <span class="n">${g.songs.length}</span></button>`).join('');
  const songs = (groups.find((g) => g.label === active)?.songs ?? []).map((s) =>
    `<li><button data-file="${esc(s.file)}"${s.file === selected ? ' aria-current="true"' : ''}>${esc(s.title)}</button></li>`).join('');
  return `<div class="keys">${keys}</div><ul class="tape">${songs}</ul>`;
}

export function mountLibrary(root: HTMLElement, sel: HTMLSelectElement, now: HTMLElement): void {
  const groups: Group[] = [...sel.querySelectorAll('optgroup')].map((og) => ({
    label: og.label, songs: [...og.querySelectorAll('option')].map((o) => ({ file: o.value, title: o.text })),
  }));
  let active = groupOf(groups, sel.value);
  const render = () => {
    root.innerHTML = renderLibrary(groups, active, sel.value);
    now.textContent = sel.selectedOptions[0]?.text ?? '';
  };
  root.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest('button');
    if (!b) return;
    if (b.dataset.cat) active = groups[+b.dataset.cat].label;
    else if (b.dataset.file && b.dataset.file !== sel.value) {
      sel.value = b.dataset.file;
      sel.dispatchEvent(new Event('change'));
    }
    render();
    root.querySelector<HTMLElement>(`[data-cat="${b.dataset.cat}"], [data-file="${b.dataset.file}"]`)?.focus();
  });
  render();
}
