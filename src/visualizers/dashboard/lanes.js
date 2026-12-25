export default function lanesPanel({ g, w, h, pad, analysis, analysisState }) {
  const labels = ['KICK', 'SNR', 'HAT', 'BASS', 'CHRD', 'LEAD', 'FX'];
  const top = pad - 4;
  const bottom = h - 26;
  const vx = w * 0.5;
  const vy = top;
  const spread = w * 0.42;

  // perspective road
  g.fillStyle = '#e0ddd6';
  g.beginPath();
  g.moveTo(vx - spread * 0.15, vy);
  g.lineTo(vx + spread * 0.15, vy);
  g.lineTo(vx + spread, bottom);
  g.lineTo(vx - spread, bottom);
  g.closePath();
  g.fill();

  labels.forEach((label, i) => {
    const u = labels.length === 1 ? 0.5 : i / (labels.length - 1);
    const xTop = vx + (u - 0.5) * spread * 0.3;
    const xBot = vx + (u - 0.5) * 2 * spread;
    const hit = analysisState ? (analysisState.laneHits[label.toLowerCase()] || 0) : 0;

    const colWTop = spread * 0.03;
    const colWBot = spread * 0.24;
    g.fillStyle = hit > 0.25 ? '#d9481f' : '#1a1a1a';
    g.beginPath();
    g.moveTo(xTop - colWTop, vy);
    g.lineTo(xTop + colWTop, vy);
    g.lineTo(xBot + colWBot, bottom);
    g.lineTo(xBot - colWBot, bottom);
    g.closePath();
    g.fill();

    // dashed steps down lane
    const steps = 12;
    for (let s = 0; s < steps; s++) {
      const p = s / steps;
      const px = xTop + (xBot - xTop) * p;
      const py = vy + (bottom - vy) * p;
      const cw = colWTop + (colWBot - colWTop) * p;
      g.fillStyle = (s % 3 === 0) ? '#e8e6e1' : 'rgba(232,230,225,0.65)';
      g.fillRect(px - cw * 0.7, py, cw * 1.4, 3);
    }
  });

  // labels
  g.fillStyle = '#555';
  g.font = '9px ui-monospace,monospace';
  labels.forEach((label, i) => {
    const x = 14 + i * ((w - 28) / labels.length);
    g.fillText(label, x, h - 8);
  });
}