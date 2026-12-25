export default function auxPanel({ g, w, h, pad, analysis, analysisState }) {
  const left = 14, right = w - 14, top = pad - 6, bottom = h - 10;
  const pw = right - left;
  const waveH = (bottom - top) * 0.42;

  // Waveform strip
  if (analysis) {
    const time = analysis.time;
    g.beginPath();
    for (let i = 0; i < time.length; i += 2) {
      const x = left + (i / time.length) * pw;
      const y = top + waveH * 0.5 + ((time[i] - 128) / 128) * waveH * 0.42;
      i === 0 ? g.moveTo(x, y) : g.lineTo(x, y);
    }
    g.strokeStyle = '#222';
    g.lineWidth = 1.2;
    g.stroke();
  }

  // Activity bars per lane
  const lanes = ['DR', 'INST', 'BASS', 'FX'];
  const laneTop = top + waveH + 14;
  const laneH = (bottom - laneTop) / lanes.length;

  lanes.forEach((label, idx) => {
    const y = laneTop + idx * laneH;
    g.fillStyle = '#555';
    g.font = '9px ui-monospace,monospace';
    g.fillText(label, 8, y + laneH * 0.6);

    const x0 = left + 42;
    const cw = (right - x0) / 28;
    for (let c = 0; c < 28; c++) {
      const v = analysis ? analysis.bins[(c * 8 + idx * 20) % 256] : 0;
      const active = v > 0.25;
      g.fillStyle = active ? (c > 18 ? '#d9481f' : '#222') : '#c9c6bf';
      g.fillRect(x0 + c * cw, y + 2, cw - 2, laneH - 6);
    }
  });
}