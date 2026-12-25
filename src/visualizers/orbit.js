export default function orbit({ g, w, h, t, analysis, state }) {
  const cx = w / 2, cy = h / 2;
  const r = Math.min(w, h) * 0.27;
  const react = state.reactivity / 0.75;

  for (let ring = 0; ring < 5; ring++) {
    g.beginPath();
    for (let i = 0; i <= 360; i++) {
      const a = i * Math.PI / 180;
      const idx = Math.floor(i / 360 * 255);
      const v = analysis ? analysis.bins[idx] : 0;
      const rr = r * (0.48 + ring * 0.16) + v * r * 0.6 * react;
      const dir = ring % 2 ? 1 : -1;
      const x = cx + Math.cos(a + t * 0.08 * dir) * rr;
      const y = cy + Math.sin(a + t * 0.08 * dir) * rr * 0.58;
      i === 0 ? g.moveTo(x, y) : g.lineTo(x, y);
    }
    g.strokeStyle = ring % 2 ? state.secondary : state.primary;
    g.globalAlpha = 0.25 + ring * 0.12;
    g.lineWidth = ring === 4 ? 3 : 1.6;
    if (state.bloom) { g.shadowColor = state.primary; g.shadowBlur = state.glow * 30; }
    g.stroke();
  }
  g.globalAlpha = 1;
  g.shadowBlur = 0;
}