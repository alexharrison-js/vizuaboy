import terrain from '../terrain.js';

export default function spectrumPanel(ctx) {
  const { g, w, h, pad } = ctx;
  g.save();
  g.beginPath();
  g.rect(0, pad - 20, w, h - pad + 20);
  g.clip();

  g.save();
  g.translate(0, 8);
  g.scale(1, 1.1);
  terrain({
    ...ctx,
    g,
    w: w * 0.92,
    h: (h - pad) * 1.15,
    state: {
      ...ctx.state,
      primary: '#1a1a1a',
      secondary: '#999',
      bg: '#e8e6e1',
      bloom: false,
      detail: 0.85,
    },
  });
  g.restore();

  // orange front ridge accent
  g.strokeStyle = '#d9481f';
  g.lineWidth = 2.5;
  g.beginPath();
  const baseY = h - 6;
  for (let i = 0; i <= 160; i++) {
    const x = i / 160 * w;
    const v = ctx.analysis ? ctx.analysis.bins[Math.floor(i / 160 * 255)] : 0;
    const y = baseY - v * (h * 0.22) * (ctx.state.reactivity / 0.75);
    i === 0 ? g.moveTo(x, y) : g.lineTo(x, y);
  }
  g.stroke();
  g.restore();

  g.fillStyle = '#555';
  g.font = '10px ui-monospace,monospace';
  g.fillText('45 Hz — 13 kHz', w - 110, 20);
}