// A/B switcher plus the open/close behaviour variants C (drawer) and D (pop-down list) need.
const root = document.documentElement;
const q = new URLSearchParams(location.search);
const v = root.dataset.v;
const NAMES = { A: 'Tape rack, left', B: 'Cassette cases, right', C: 'Tape drawer', D: 'Cassette strip + pop-down' };
if (q.has('shot')) root.dataset.shot = '';
if (q.has('open')) root.classList.add('open');

const bar = document.createElement('nav');
bar.id = 'ab';
bar.innerHTML = `<span>${NAMES[v]}</span>` + Object.keys(NAMES).map((k) =>
  `<a href="?v=${k}"${k === v ? ' aria-current="page"' : ''} title="${NAMES[k]}">${k}</a>`).join('');
document.body.append(bar);

const lib = document.getElementById('library');
const setOpen = (on) => root.classList.toggle('open', on);

if (v === 'C') {
  const b = document.createElement('button');
  b.textContent = '⏏ Tapes';
  b.addEventListener('click', () => setOpen(true));
  document.getElementById('controls').prepend(b);
}
if (v === 'C' || v === 'D') {
  // capture phase: library.ts re-renders on click, so read the target before it is replaced
  lib.addEventListener('click', (e) => {
    const t = e.target.closest('button');
    if (t?.dataset.file) setOpen(false);
    else if (t?.dataset.cat && v === 'D') setOpen(t.getAttribute('aria-pressed') !== 'true' || !root.classList.contains('open'));
  }, true);
  document.addEventListener('click', (e) => {
    if (!lib.contains(e.target) && !e.target.closest('#controls button:first-child')) setOpen(false);
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') setOpen(false); });
}
