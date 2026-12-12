// ABC reader (docs/features/song-import.md §2): first tune -> Lines, one Line per voice. Beats are quarter notes.
import type { Line, Lines } from './score';

const DEFAULT_BPM = 100;
const SEMI: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const FIFTHS: Record<string, number> = { F: -1, C: 0, G: 1, D: 2, A: 3, E: 4, B: 5 };
const MODE_SHIFT: Record<string, number> = { maj: 0, ion: 0, mix: -1, dor: -2, min: -3, aeo: -3, phr: -4, loc: -5, lyd: 1 };
const SHARP_ORDER = 'FCGDAEB';
const HOLD = '_';
const NOT_TUNE = 'not an ABC tune';

interface Ev { pitch: number; beats: number; tie: boolean; line: number; cont?: boolean }
interface Voice { id: string; name: string; evs: Ev[]; lines: number; words: Map<number, string>; acc: Map<string, number> }

// Key signature as a letter -> semitone offset map.
function keySig(k: string): Record<string, number> {
  const m = /^\s*([A-G])([#b]?)\s*([A-Za-z]*)/.exec(k);
  const out: Record<string, number> = {};
  if (!m) return out;
  const mode = m[3].toLowerCase();
  const key = mode.startsWith('m') && !mode.startsWith('maj') && !mode.startsWith('mix') ? 'min' : mode.slice(0, 3);
  let n = FIFTHS[m[1]] + (m[2] === '#' ? 7 : m[2] === 'b' ? -7 : 0) + (MODE_SHIFT[key] ?? 0);
  for (let i = 0; i < Math.abs(n); i++) out[n > 0 ? SHARP_ORDER[i] : SHARP_ORDER[6 - i]] = n > 0 ? 1 : -1;
  return out;
}

function meterBeats(m: string): { beats: number; compound: boolean } {
  const f = /^(\d+)\/(\d+)/.exec(m);
  if (m.trim() === 'C') return { beats: 4, compound: false };
  if (m.trim() === 'C|') return { beats: 4, compound: false };
  if (!f) return { beats: 4, compound: false };
  return { beats: (+f[1] / +f[2]) * 4, compound: +f[2] === 8 && +f[1] % 3 === 0 };
}

function parseTempo(q: string): number | undefined {
  const s = q.replace(/"[^"]*"/g, '');
  const f = /(\d+)\/(\d+)\s*=\s*(\d+)/.exec(s);
  if (f) return (+f[1] / +f[2]) * 4 * +f[3];
  const b = /^\s*(\d+)\s*$/.exec(s);
  return b ? +b[1] : undefined;
}

// Turn a w: line into slots; '-' joins a slot to the next, '_' and '*' are holds, '~' joins words, '|' is ignored.
function slots(w: string): { t: string; join: boolean }[] {
  const out: { t: string; join: boolean }[] = [];
  for (const word of w.trim().replace(/^\d+\.\s*~?/, '').split(/\s+/)) {
    const parts = word.split('-');
    parts.forEach((p, i) => {
      const t = p.replace(/[|~\\]/g, '');
      if (t) out.push({ t: t === '*' ? HOLD : t, join: false });
      if (i < parts.length - 1 && out.length) out[out.length - 1].join = true;
    });
  }
  return out;
}

export function readAbc(text: string): Lines {
  const src = text.replace(/^\uFEFF/, '').split(/\r\n|\r|\n/);
  const x0 = Math.max(0, src.findIndex(l => /^X:/.test(l)));
  let title = '', composer = '', bpm: number | undefined, unit: number | undefined, meter = '', sawK = false;
  let sig: Record<string, number> = {};
  const voices = new Map<string, Voice>();
  const voice = (id: string, name?: string): Voice => {
    let v = voices.get(id);
    if (!v) voices.set(id, v = { id, name: name || id, evs: [], lines: 0, words: new Map(), acc: new Map() });
    else if (name && v.name === v.id) v.name = name;
    return v;
  };
  let cur: Voice | undefined;
  const setVoice = (rest: string) => {
    const id = rest.trim().split(/\s+/)[0] || '1';
    const nm = /(?:name|nm)\s*=\s*(?:"([^"]*)"|(\S+))/.exec(rest);
    cur = voice(id, nm ? nm[1] ?? nm[2] : undefined);
  };
  const L = () => {
    const m = /^(\d+)\/(\d+)/.exec(meter);
    return unit ?? (m && +m[1] / +m[2] < 0.75 ? 1 / 16 : 1 / 8);
  };
  let lastEv: Ev | undefined;
  let tup = 0, tupF = 1, brokenNext = 0;

  for (let j = x0; j < src.length; j++) {
    if (src[j].startsWith('%')) continue; // comment lines are not blank lines
    let line = src[j].replace(/(^|\s)%.*$/, '');
    if (j > x0 && /^X:/.test(line)) break;
    if (!line.trim()) { if (sawK) break; continue; }
    const f = /^([A-Za-z+]):\s*(.*)$/.exec(line);
    if (f) {
      const [, c, v] = f;
      if (c === 'T') title ||= v.trim();
      else if (c === 'C') composer ||= v.trim();
      else if (c === 'M') meter = v.trim();
      else if (c === 'L') { const m = /^(\d+)\/(\d+)/.exec(v); if (m) unit = +m[1] / +m[2]; }
      else if (c === 'Q') bpm ??= parseTempo(v);
      else if (c === 'K') { sig = keySig(v); sawK = true; }
      else if (c === 'V') setVoice(v);
      else if (c === 'w' && sawK) { if (cur && cur.lines > 0 && !cur.words.has(cur.lines - 1)) cur.words.set(cur.lines - 1, v); }
      continue;
    }
    if (!sawK) continue;
    const iv = /^\s*\[V:\s*([^\]]*)\]/.exec(line); // inline voice switch at line start
    if (iv) { setVoice(iv[1]); line = line.slice(iv[0].length); if (!line.trim()) continue; }
    for (const q of line.matchAll(/\[Q:([^\]]*)\]/g)) bpm ??= parseTempo(q[1]);
    const v = (cur ??= voice('1'));
    const li = v.lines++;
    const push = (pitch: number, beats: number, tie = false) => {
      if (tup > 0) { beats *= tupF; tup--; }
      const ev: Ev = { pitch, beats, tie, line: li };
      if (brokenNext) {
        const n = Math.abs(brokenNext);
        const hi = 2 - 2 ** -n, lo = 2 ** -n;
        if (lastEv) lastEv.beats *= brokenNext > 0 ? hi : lo;
        ev.beats *= brokenNext > 0 ? lo : hi;
        brokenNext = 0;
      }
      v.evs.push(ev);
      lastEv = ev;
    };
    const len = (s: string, p: number): [number, number] => {
      const m = /^(\d+)?(\/+)?(\d+)?/.exec(s.slice(p))!;
      let r = m[1] ? +m[1] : 1;
      if (m[2]) r /= m[3] && m[2].length === 1 ? +m[3] : 2 ** m[2].length;
      return [r, p + m[0].length];
    };
    // returns [midi, newPos] for one note spelled at p
    const pitchAt = (s: string, p: number): [number, number] | undefined => {
      const m = /^(\^\^|__|\^|_|=)?([A-Ga-g])([',]*)/.exec(s.slice(p));
      if (!m) return undefined;
      const up = m[2] === m[2].toLowerCase();
      const L0 = m[2].toUpperCase();
      let base = 60 + SEMI[L0] + (up ? 12 : 0);
      for (const ch of m[3]) base += ch === "'" ? 12 : -12;
      const k = `${L0}${base}`;
      const a = m[1] ? { '^^': 2, __: -2, '^': 1, _: -1, '=': 0 }[m[1]]! : undefined;
      if (a !== undefined) v.acc.set(k, a);
      return [base + (v.acc.get(k) ?? sig[L0] ?? 0), p + m[0].length];
    };
    const s = line.replace(/\\\s*$/, '');
    for (let p = 0; p < s.length;) {
      const ch = s[p];
      if (/\s/.test(ch) || '.:]&'.includes(ch) || 'HIJKLMNOPQRSTUVuvy'.includes(ch)) { p++; continue; }
      if (ch === '"' || ch === '!' || ch === '+') { const e = s.indexOf(ch, p + 1); p = e < 0 ? s.length : e + 1; continue; }
      if (ch === '{') { const e = s.indexOf('}', p); p = e < 0 ? s.length : e + 1; continue; }
      if (ch === ')') { p++; continue; }
      if (ch === '|') { v.acc.clear(); p++; continue; }
      if (ch === '(') {
        const m = /^\((\d+)(?::(\d*))?(?::(\d*))?/.exec(s.slice(p));
        if (m) {
          const pp = +m[1];
          const dflt = pp === 2 ? 3 : pp === 3 ? 2 : pp === 4 ? 3 : pp === 6 ? 2 : pp === 8 ? 3 : meterBeats(meter).compound ? 3 : 2;
          const q = m[2] ? +m[2] : dflt;
          tup = m[3] ? +m[3] : pp;
          tupF = q / pp;
          p += m[0].length;
        } else p++;
        continue;
      }
      if (ch === '[') {
        if (s[p + 1] === '|') { v.acc.clear(); p += 2; continue; }
        if (/^\[[A-Za-z]:/.test(s.slice(p))) { const e = s.indexOf(']', p); p = e < 0 ? s.length : e + 1; continue; }
        let q = p + 1, top = -1, inner = 0, tie = false;
        for (; q < s.length && s[q] !== ']';) {
          const r = pitchAt(s, q);
          if (r) {
            const [l, e] = len(s, r[1]);
            if (!inner) inner = l;
            top = Math.max(top, r[0]);
            q = e;
          } else { if (s[q] === '-') tie = true; q++; }
        }
        const [outer, e] = len(s, q + 1);
        p = e;
        if (s[p] === '-') { tie = true; p++; }
        if (top >= 0) push(top, (inner || 1) * outer * L() * 4, tie);
        continue;
      }
      const r = pitchAt(s, p);
      if (r) {
        const [l, e] = len(s, r[1]);
        p = e;
        let tie = false;
        if (s[p] === '-') { tie = true; p++; }
        push(r[0], l * L() * 4, tie);
        continue;
      }
      if ('zZx'.includes(ch)) {
        const [l, e] = len(s, p + 1);
        p = e;
        push(0, ch === 'Z' ? l * meterBeats(meter).beats : l * L() * 4);
        continue;
      }
      if (ch === '>' || ch === '<') {
        let n = 0;
        while (s[p] === ch) { n++; p++; }
        brokenNext = ch === '>' ? n : -n;
        continue;
      }
      p++; // ponytail: unknown characters (decorations, ornaments) are ignored
    }
  }
  if (!sawK) throw new Error(NOT_TUNE);

  const lines: Line[] = [];
  for (const v of voices.values()) {
    const merged: Ev[] = [];
    for (const e of v.evs) {
      const prev = merged[merged.length - 1];
      if (prev && prev.tie && e.pitch === prev.pitch && e.pitch > 0) { prev.beats += e.beats; prev.tie = e.tie; }
      else merged.push({ ...e });
    }
    if (!merged.length) continue; // ponytail: voices declared without notes are dropped
    let lyrics = '';
    if (v.words.size) {
      let out = '', join = false;
      for (let li = 0; li < v.lines; li++) {
        const n = merged.filter(e => e.line === li && e.pitch > 0).length;
        const sl = slots(v.words.get(li) ?? '').slice(0, n);
        for (let k = 0; k < n; k++) {
          const t = sl[k] ?? { t: HOLD, join: false };
          out += (out ? (join ? '-' : ' ') : '') + t.t;
          join = t.join;
        }
      }
      lyrics = out;
    }
    lines.push({ id: v.id, name: v.name, notes: merged.map(e => [e.pitch, e.beats]), lyrics });
  }
  return { title, composer, bpm: bpm ?? DEFAULT_BPM, lines };
}
