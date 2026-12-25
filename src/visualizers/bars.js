import { mix } from '../palette.js';

export default function bars({ g, w, h, analysis, state }) {
  const n = Math.round(50 * (state.detail / 0.65));
  const gap = 4;
  const bw = (w * 0.84) / n;
  const react = state.reactivity / 0.75;

  for (let i = 0; i < n; i++) {
    const v = analysis ? analysis.bins[Math.floor(i / n * 255)] : 0.015;
    const x = w * 0.08 + i * bw;
    const y = h * 0.83;
    const hh = Math.max(3, v * h * 1.2 * react);
    g.fillStyle = mix(state.primary, state.secondary, (i / n) * state.colorMix);
    g.globalAlpha = 0.35 + v * 0.9;
    if (state.bloom) { g.shadowColor = state.primary; g.shadowBlur = state.glow * 25; }
    g.fillRect(x, y - hh, Math.max(1, bw - gap), hh);
  }
  g.globalAlpha = 1;
  g.shadowBlur = 0;
}