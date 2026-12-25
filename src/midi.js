import { state } from './state.js';

export function parseMidi(buf, name) {
  const d = new DataView(buf), u = new Uint8Array(buf);
  const str = i => String.fromCharCode(...u.slice(i, i + 4));
  if (str(0) !== 'MThd') throw Error('Not a Standard MIDI file');

  let p = 8 + d.getUint32(4);
  const fmt = d.getUint16(8), nt = d.getUint16(10), ppq = d.getUint16(12);
  let tempo = 500000;
  let bpm = 120;
  const notes = [];

  function vlq() {
    let v = 0, b;
    do { b = u[p++]; v = (v << 7) | (b & 127); } while (b & 128 && p < u.length);
    return v;
  }

  for (let t = 0; t < nt; t++) {
    if (str(p) !== 'MTrk') break;
    const end = p + 8 + d.getUint32(p + 4);
    p += 8;
    let tick = 0, status = 0;
    const open = {};
    while (p < end) {
      tick += vlq();
      let b = u[p++];
      if (b < 128) { p--; b = status; } else status = b;
      if (b === 255) {
        const type = u[p++], len = vlq();
        if (type === 81 && len === 3) {
          tempo = (u[p] << 16) | (u[p + 1] << 8) | u[p + 2];
          bpm = Math.round(60000000 / tempo);
        }
        p += len; continue;
      }
      if (b === 240 || b === 247) { p += vlq(); continue; }
      status = b;
      const cmd = b & 240, ch = b & 15;
      const n = u[p++];
      const v = (cmd === 192 || cmd === 208) ? 0 : u[p++];
      const key = ch + ':' + n;
      if (cmd === 144 && v) open[key] = { n, tick, vel: v };
      else if (cmd === 128 || (cmd === 144 && !v)) {
        if (open[key]) {
          const a = open[key];
          notes.push({
            note: a.n,
            start: a.tick * tempo / 1e6 / ppq,
            duration: (tick - a.tick) * tempo / 1e6 / ppq,
            velocity: a.vel / 127,
          });
          delete open[key];
        }
      }
    }
    p = end;
  }

  const src = {
    id: crypto.randomUUID(),
    name,
    kind: 'midi',
    midi: notes,
    format: fmt,
    trackCount: nt,
    bpm,
  };
  state.sources.push(src);
  return src;
}

export function getBpm() {
  for (const s of state.sources) if (s.kind === 'midi' && s.bpm) return s.bpm;
  return 120;
}

export function hasMidi() {
  return state.sources.some(s => s.kind === 'midi');
}

export function soundingNotes(t) {
  const out = new Set();
  for (const s of state.sources) {
    if (s.kind !== 'midi') continue;
    for (const n of s.midi) {
      if (t >= n.start && t <= n.start + n.duration) out.add(n.note);
    }
  }
  return out;
}

export function notesInWindow(tStart, tEnd) {
  const out = [];
  for (const s of state.sources) {
    if (s.kind !== 'midi') continue;
    for (const n of s.midi) {
      if (n.start + n.duration >= tStart && n.start <= tEnd) out.push(n);
    }
  }
  return out;
}

export function midiDuration() {
  let max = 0;
  for (const s of state.sources) {
    if (s.kind !== 'midi') continue;
    for (const n of s.midi) max = Math.max(max, n.start + n.duration);
  }
  return max;
}