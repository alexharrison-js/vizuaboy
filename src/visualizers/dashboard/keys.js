import { soundingNotes, hasMidi } from '../../midi.js';
import { getTime } from '../../audio-engine.js';

export default function keysPanel({ g, w, h, analysis, analysisState }) {
  const t = getTime();
  const active = hasMidi() ? soundingNotes(t) : new Set();

  // If no MIDI, derive active pitch classes from analysis
  const activePcs = new Set();
  if (hasMidi()) {
    for (const n of active) activePcs.add(((n % 12) + 12) % 12);
  } else if (analysisState) {
    analysisState.keys.forEach((v, i) => {
      if (v > 0.55) activePcs.add(i);
    });
  }

  const totalKeys = 52; // C0..E4 approx
  const startNote = 12;
  const kw = (w - 28) / totalKeys;
  const left = 14;
  const top = 26;
  const keyH = h - top - 26;

  const isBlack = n => [1, 3, 6, 8, 10].includes(((n % 12) + 12) % 12);
  const pitchClass = n => ((n % 12) + 12) % 12;

  // white keys first
  for (let i = 0; i < totalKeys; i++) {
    const note = startNote + i;
    if (isBlack(note)) continue;
    const x = left + i * kw;
    const on = activePcs.has(pitchClass(note));

    g.fillStyle = on ? '#d9481f' : '#f7f5f0';
    g.fillRect(x, top, kw - 1.5, keyH);
    g.strokeStyle = '#bcb9b2';
    g.lineWidth = 1;
    g.strokeRect(x + 0.5, top + 0.5, kw - 2.5, keyH);
  }

  // black keys
  for (let i = 0; i < totalKeys; i++) {
    const note = startNote + i;
    if (!isBlack(note)) continue;
    const x = left + i * kw + kw * 0.28;
    const on = activePcs.has(pitchClass(note));
    g.fillStyle = on ? '#d9481f' : '#1a1a1a';
    g.fillRect(x, top, kw * 0.58, keyH * 0.62);
  }

  // octave markers
  g.fillStyle = '#777';
  g.font = '9px ui-monospace,monospace';
  for (let oct = 0; oct <= 5; oct++) {
    const note = oct * 12;
    const i = note - startNote;
    if (i < 0 || i >= totalKeys) continue;
    const x = left + i * kw;
    g.fillText('C' + oct, x, h - 8);
  }
}