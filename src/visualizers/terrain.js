import { mix } from '../palette.js';

export default function terrain({ g, w, h, t, analysis, state }) {
  const { detail, reactivity, depth, bloom, glow, primary, secondary, bg } = state;
  const lines = Math.round(8 + detail * 32);
  const points = 160;
  const react = reactivity / 0.75;

  g.save();
  g.translate(w * 0.05, h * 0.12);
  const baseW = w * 0.9, baseH = h * 0.78;

  for (let j = lines; j >= 0; j--) {
    const z = j / lines;
    const yy = z * baseH * 0.55 + baseH * 0.32;
    g.beginPath();
    for (let i = 0; i <= points; i++) {
      const x = i / points;
      const bin = analysis ? analysis.bins[Math.floor(x * 255)] : 0;
      const env = analysis ? analysis.rms : 0;
      const wave =
        Math.sin(x * 16 + t * 0.5 + z * 2) * 0.08 +
        Math.sin(x * 37 - t * 0.32 + z) * 0.035;
      const amp = (bin * 1.8 * react + wave + env * 0.25) * baseH * (0.65 + z * 0.35);
      const persp = 1 - z * depth * 0.55;
      const px = x * baseW;
      const py = yy - amp * persp;
      i === 0 ? g.moveTo(px, py) : g.lineTo(px, py);
    }
    g.strokeStyle = j === 0 ? primary : mix(secondary, bg, 0.68 + z * 0.22);
    g.globalAlpha = j === 0 ? 0.95 : 0.2 + 0.6 * (1 - z);
    g.lineWidth = j === 0 ? 3 : 1.3;
    if (bloom) { g.shadowColor = primary; g.shadowBlur = glow * 22; }
    g.stroke();
  }
  g.restore();
  g.globalAlpha = 1;
  g.shadowBlur = 0;
}