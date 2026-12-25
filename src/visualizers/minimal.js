export default function minimal({ g, w, h, analysis, state }) {
  if (!analysis) return;
  const t = analysis.time;
  const n = t.length;
  const cx = h * 0.54;
  const react = state.reactivity / 0.75;

  g.beginPath();
  for (let i = 0; i < n; i += 3) {
    const x = i / n * w;
    const y = cx + (t[i] - 128) / 128 * h * 0.22 * react;
    i === 0 ? g.moveTo(x, y) : g.lineTo(x, y);
  }
  g.strokeStyle = state.primary;
  g.lineWidth = 2.5;
  g.globalAlpha = 0.9;
  if (state.bloom) { g.shadowColor = state.primary; g.shadowBlur = state.glow * 30; }
  g.stroke();
  g.globalAlpha = 1;
  g.shadowBlur = 0;
}