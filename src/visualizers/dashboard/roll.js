import { notesInWindow, hasMidi, getBpm } from '../../midi.js';
import { getTime } from '../../audio-engine.js';

export default function rollPanel({ g, w, h, pad, analysis, analysisState, state }) {
  const t = getTime();
  const windowSec = 4.5;
  const t0 = Math.max(0, t - 1.2);
  const t1 = t0 + windowSec;

  const left = 54;
  const right = w - 14;
  const top = pad - 10;
  const bottom = h - 58;
  const pw = right - left;
  const ph = bottom - top;

  // pitch rows C0..C5
  const minNote = 12, maxNote = 84;
  const rowCount = maxNote - minNote;

  // background pitch lanes
  for (let r = 0; r <= rowCount; r += 2) {
    const y = top + (r / rowCount) * ph;
    g.fillStyle = r % 12 === 0 ? '#d6d3cc' : '#eeece7';
    g.fillRect(left, y, pw, ph / rowCount);
  }

  // octave labels
  g.fillStyle = '#666';
  g.font = '10px ui-monospace,monospace';
  for (let oct = 0; oct <= 5; oct++) {
    const note = oct * 12;
    const y = top + ((maxNote - note) / rowCount) * ph;
    g.fillText('C' + oct, 18, y + 4);
    g.strokeStyle = '#c9c6bf';
    g.beginPath(); g.moveTo(left, y); g.lineTo(right, y); g.stroke();
  }

  // playhead
  const playX = left + ((t - t0) / windowSec) * pw;
  g.strokeStyle = '#111';
  g.lineWidth = 1.5;
  g.beginPath();
  g.moveTo(playX, top);
  g.lineTo(playX, bottom);
  g.stroke();

  // MIDI notes if loaded
  if (hasMidi()) {
    const notes = notesInWindow(t0, t1);
    for (const n of notes) {
      const x = left + ((n.start - t0) / windowSec) * pw;
      const ww = Math.max(3, (n.duration / windowSec) * pw);
      const y = top + ((maxNote - n.note) / rowCount) * ph;
      const active = t >= n.start && t <= n.start + n.duration;

      g.fillStyle = active ? '#d9481f' : '#1a1a1a';
      g.globalAlpha = active ? 0.95 : 0.72;
      g.fillRect(x, y - ph / rowCount * 0.45, ww, ph / rowCount * 0.9);
      g.globalAlpha = 1;
    }
  } else if (analysis) {
    // fallback: map FFT energy to approximate pitch blocks near playhead
    for (let i = 4; i < 160; i++) {
      const v = analysis.bins[i];
      if (v < 0.18) continue;
      const hz = 40 * Math.pow(2, i / 24);
      const note = Math.round(69 + 12 * Math.log2(hz / 440));
      const y = top + ((maxNote - note) / rowCount) * ph;
      g.fillStyle = i % 4 === 0 ? '#d9481f' : '#1a1a1a';
      g.globalAlpha = 0.18 + v * 0.55;
      g.fillRect(playX - 4, y - 3, 18 + v * 80, 6);
    }
    g.globalAlpha = 1;
  }

  // bottom trigger lanes: KICK / SNARE / HAT
  const lanes = ['kick', 'snare', 'hat'];
  const laneH = 10;
  lanes.forEach((lane, idx) => {
    const y = bottom + 10 + idx * 13;
    g.fillStyle = '#666';
    g.font = '9px ui-monospace,monospace';
    g.fillText(lane.toUpperCase(), 10, y + 8);

    const hit = analysisState ? analysisState.laneHits[lane] : 0;
    for (let i = 0; i < 60; i++) {
      const x = left + (i / 60) * pw;
      const v = (Math.sin(i * 1.7 + idx * 2 + Math.floor(t * 2)) * 0.5 + 0.5) * hit;
      g.fillStyle = v > 0.35 ? '#1a1a1a' : '#d0cdc6';
      g.fillRect(x, y, 5, 7);
    }
  });

  // footer: bar, tempo, sounding
  const bpm = getBpm();
  const bar = (t / (240 / bpm)).toFixed(1);
  g.fillStyle = '#555';
  g.font = '10px ui-monospace,monospace';
  g.fillText('BAR', 10, h - 12);
  g.fillText('TEMPO', 150, h - 12);
  g.fillText('SOUNDING', w - 260, h - 12);

  g.fillStyle = '#111';
  g.font = 'bold 12px ui-monospace,monospace';
  g.fillText(bar, 10, h - 1);
  g.fillText(bpm + ' BPM', 150, h - 1);
  g.fillText('D#2 F#2 G#2 A#2 C#3 F3', w - 260, h - 1);
}