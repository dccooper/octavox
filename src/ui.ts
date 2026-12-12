import { parseMidi } from './midi';
import { allocate, DOLLS } from './choir';
import { renderVoice, REVERB_T60 } from './synth';
import { mixdown, encodeWav } from './wav';
import { drawDoll, artCells } from './art';
import { segmentAt, gainsFor, loadErrorMessage, positionAt, formatTime, MASTER_GAIN } from './player';
import { segmentNote, mouthFor } from './phonemes';
import { applyLeads } from './timing';
import type { Note, Segment, Song } from './types';
import { mountLibrary } from './library';

const SR = 22050;

/** Mouth segments for a doll: the same lead-shifted notes the synth sings. */
export function leadSegments(notes: Note[]): Segment[] {
  return applyLeads(notes).flatMap(segmentNote);
}

interface Cell {
  name: string;
  root: HTMLElement;
  pre: HTMLPreElement;
  art?: string;
  syl: HTMLElement;
  buffer: Float32Array;
  segs: Segment[];
  labels: { start: number; end: number; text: string }[];
  gain?: GainNode;
  src?: AudioBufferSourceNode;
}

export function initUi(doc: Document): void {
  const $ = <T extends HTMLElement>(id: string) => doc.getElementById(id) as T;
  const grid = $('grid');
  const sel = $<HTMLSelectElement>('song');
  const playBtn = $<HTMLButtonElement>('play');
  const playLabel = $('play-label');
  const lofi = $<HTMLInputElement>('lofi');
  const wavBtn = $<HTMLButtonElement>('wav');
  const status = $('status');
  const fill = $('fill');
  const time = $('time');

  const muted = new Set<string>();
  let solo: string | null = null;
  let cells: Cell[] = [];
  let duration = 0;
  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  let playing = false;
  let startTime = 0;
  let offset = 0;
  let raf = 0;
  let loadId = 0;
  let loading = false;
  let starting = false;

  const names = () => cells.map((c) => c.name);
  const gains = () => gainsFor(names(), muted, solo);

  function applyGains(): void {
    const g = gains();
    cells.forEach((c, i) => {
      if (c.gain) c.gain.gain.value = g[i];
      c.root.classList.toggle('muted', g[i] === 0);
      c.root.classList.toggle('solo', solo === c.name);
      c.root.setAttribute('aria-pressed', String(g[i] === 0));
    });
  }

  function showTime(t: number): void {
    fill.style.width = `${duration > 0 ? Math.min(100, (100 * t) / duration) : 0}%`;
    time.textContent = `${formatTime(t)} / ${formatTime(duration)}`;
  }

  function draw(c: Cell, mouth: string, syl: string): void {
    const off = gains()[cells.indexOf(c)] === 0;
    const art = drawDoll(c.name, off ? ' ' : mouth, off);
    if (c.art !== art) {
      c.art = art;
      c.pre.replaceChildren(...artCells(art).flatMap((row, r) => [...(r ? ['\n'] : []), ...row.map((ch) => {
        const i = doc.createElement('i');
        i.textContent = ch;
        return i;
      })]));
    }
    c.root.classList.toggle('singing', !off && mouth !== '.');
    c.syl.textContent = syl;
  }

  function buildGrid(): void {
    grid.textContent = '';
    cells = DOLLS.map((d) => {
      const root = doc.createElement('div');
      root.className = 'doll';
      root.tabIndex = 0;
      root.setAttribute('role', 'button');
      root.setAttribute('aria-label', `${d.name}, ${d.voice}: Enter to mute, Shift+Enter to solo`);
      const lcd = doc.createElement('div');
      lcd.className = 'lcd';
      const pre = doc.createElement('pre');
      pre.setAttribute('aria-hidden', 'true');
      const syl = doc.createElement('div');
      syl.className = 'syl';
      lcd.append(pre, syl);
      const plate = doc.createElement('div');
      plate.className = 'plate';
      const label = doc.createElement('div');
      const name = doc.createElement('div');
      name.className = 'name';
      name.textContent = d.name;
      const part = doc.createElement('div');
      part.className = 'part';
      part.textContent = d.voice;
      label.append(name, part);
      const led = doc.createElement('span');
      led.className = 'led';
      led.setAttribute('aria-hidden', 'true');
      plate.append(label, led);
      root.append(lcd, plate);
      const cell: Cell = { name: d.name, root, pre, syl, buffer: new Float32Array(0), segs: [], labels: [] };
      const toggle = (shift: boolean) => {
        if (shift) solo = solo === d.name ? null : d.name;
        else if (muted.has(d.name)) muted.delete(d.name);
        else muted.add(d.name);
        applyGains();
        cells.forEach((c) => draw(c, '.', ''));
      };
      root.addEventListener('click', (e) => toggle(e.shiftKey));
      root.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        e.preventDefault();
        toggle(e.shiftKey);
      });
      grid.append(root);
      return cell;
    });
  }

  async function load(): Promise<void> {
    const id = ++loadId;
    stop(true);
    status.textContent = 'Rendering…';
    const t0 = performance.now();
    loading = true;
    playBtn.disabled = true;
    wavBtn.disabled = true;
    const file = sel.value;
    let song: Song;
    let httpStatus: number | undefined;
    try {
      const res = await fetch(`${import.meta.env.BASE_URL}${file}`);
      httpStatus = res.status;
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      song = parseMidi(new Uint8Array(await res.arrayBuffer()));
    } catch (e) {
      if (id !== loadId) return;
      status.textContent = loadErrorMessage(file, e, httpStatus);
      cells.forEach((c) => { c.buffer = new Float32Array(0); c.segs = []; c.labels = []; draw(c, ".", ""); });
      loading = false;
      return;
    }
    if (id !== loadId) return;
    const alloc = allocate(song);
    duration = song.duration + REVERB_T60; // room for the reverb tail after the last note
    const next = DOLLS.map((d, voice) => {
      const notes = alloc[d.name] ?? [];
      const buffer = renderVoice(notes, { sampleRate: SR, duration, lofi: lofi.checked, formantScale: d.formantScale, voice });
      const segs: Segment[] = [];
      const labels: Cell['labels'] = [];
      segs.push(...leadSegments(notes));
      for (const n of notes) {
        labels.push({ start: n.start, end: n.start + n.dur, text: n.phonemes.join(' ') });
      }
      return { buffer, segs, labels };
    });
    if (id !== loadId) return;
    cells.forEach((c, i) => Object.assign(c, next[i]));
    const ms = Math.round(performance.now() - t0);
    console.info(`render ${ms} ms`);
    status.textContent = `Rendered in ${ms} ms`;
    showTime(0);
    cells.forEach((c) => draw(c, '.', ''));
    applyGains();
    loading = false;
    playBtn.disabled = false;
    wavBtn.disabled = false;
  }

  function stop(reset: boolean): void {
    cancelAnimationFrame(raf);
    for (const c of cells) {
      try { c.src?.stop(); } catch { /* already stopped */ }
      c.src = undefined;
    }
    if (playing && ctx && !reset) offset = positionAt(ctx.currentTime, startTime, duration);
    if (reset) offset = 0;
    playing = false;
    playLabel.textContent = 'Play';
    playBtn.classList.remove('on');
    showTime(offset);
  }

  function tick(): void {
    if (!playing || !ctx) return;
    const t = positionAt(ctx.currentTime, startTime, Infinity);
    if (t >= duration) {
      stop(true);
      cells.forEach((c) => draw(c, '.', ''));
      return;
    }
    showTime(t);
    for (const c of cells) {
      const seg = segmentAt(c.segs, t);
      const lab = c.labels.find((l) => t >= l.start && t < l.end);
      draw(c, mouthFor(seg?.code ?? null), lab?.text ?? '');
    }
    raf = requestAnimationFrame(tick);
  }

  async function play(): Promise<void> {
    if (loading || starting || playing) return;
    starting = true;
    if (!ctx) { // created on user click (autoplay policy)
      ctx = new AudioContext();
      master = ctx.createGain();
      master.gain.value = MASTER_GAIN;
      master.connect(ctx.destination);
    }
    const myLoad = loadId;
    try { await ctx.resume(); } finally { starting = false; }
    if (myLoad !== loadId || loading) return;
    const g = gains();
    cells.forEach((c, i) => {
      const buf = ctx!.createBuffer(1, Math.max(1, c.buffer.length), SR);
      buf.copyToChannel(c.buffer as Float32Array<ArrayBuffer>, 0);
      const src = ctx!.createBufferSource();
      src.buffer = buf;
      const gain = ctx!.createGain();
      gain.gain.value = g[i];
      src.connect(gain).connect(master!);
      src.start(0, offset);
      c.src = src;
      c.gain = gain;
    });
    startTime = ctx.currentTime - offset;
    playing = true;
    playLabel.textContent = 'Pause';
    playBtn.classList.add('on');
    raf = requestAnimationFrame(tick);
  }

  playBtn.addEventListener('click', () => {
    if (playing) stop(false);
    else void play();
  });
  sel.addEventListener('change', () => void load());
  lofi.addEventListener('change', () => void load());
  wavBtn.addEventListener('click', () => {
    if (loading) return;
    const mix = mixdown(cells.map((c) => c.buffer), gains());
    const blob = new Blob([encodeWav(mix, SR) as Uint8Array<ArrayBuffer>], { type: 'audio/wav' });
    const a = doc.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = sel.value.replace(/\.mid$/, '') + '.wav';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });

  mountLibrary($('library'), sel, $('now'));
  buildGrid();
  void load();
}
