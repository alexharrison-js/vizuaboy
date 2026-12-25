import { mix } from '../palette.js';

export default function glitchMosaic({ g, w, h, t, analysis, state }) {
  const react = state.reactivity / 0.75;
  const rms = analysis ? analysis.rms : 0.1;

  // Base color blocks
  const cols = Math.round(10 + state.detail * 22);
  const rows = Math.round(cols * (h / w));
  const bw = w / cols;
  const bh = h / rows;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const bin = Math.floor(((r * cols + c) / (rows * cols)) * 255);
      const energy = analysis ? analysis.bins[bin] : 0.1;
      const hue = (c * 17 + r * 31 + t * 90) % 360;

      const x = c * bw + Math.sin(r + t * 2) * (energy * bw * 0.5 * react);
      const y = r * bh + Math.cos(c + t * 2) * (energy * bh * 0.5 * react);

      g.fillStyle = `hsla(${hue},${60 + energy * 40}%,${35 + energy * 35}%,${0.35 + energy * 0.55})`;
      g.fillRect(x, y, bw * 1.08, bh * 1.08);

      if (energy > 0.42) {
        g.strokeStyle = state.primary;
        g.globalAlpha = (energy - 0.42) * 1.6;
        g.lineWidth = 1.5;
        g.strokeRect(x, y, bw * 1.08, bh * 1.08);
        g.globalAlpha = 1;
      }
    }
  }

  // Fracture lines / displacement shards
  const shards = Math.round(40 + state.detail * 120 * (0.4 + rms * 2.5));
  for (let i = 0; i < shards; i++) {
    const x = Math.random() * w;
    const y = Math.random() * h;
    const sw = 20 + Math.random() * 160;
    const sh = 8 + Math.random() * 90;

    g.save();
    g.beginPath();
    g.rect(x, y, sw, sh);
    g.clip();
    g.translate((Math.random() - 0.5) * 60 * react, (Math.random() - 0.5) * 40 * react);
    g.fillStyle = mix(state.primary, state.secondary, Math.random());
    g.globalAlpha = 0.15 + rms * 0.5;
    g.fillRect(x, y, sw, sh);
    g.restore();
  }

  // Diagonal glitch cuts
  g.strokeStyle = 'rgba(255,255,255,0.45)';
  const cuts = Math.round(12 + rms * 30 * react);
  for (let i = 0; i < cuts; i++) {
    const x = Math.random() * w;
    const y = Math.random() * h;
    const len = 80 + Math.random() * 400;
    g.lineWidth = 1 + Math.random() * 2;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + len * 0.6, y - len * 0.9);
    g.stroke();
  }

  // RGB channel tearing bars
  if (rms > 0.18) {
    for (let i = 0; i < 14; i++) {
      const y = Math.random() * h;
      const hh = 2 + Math.random() * 14;
      g.fillStyle = i % 3 === 0 ? 'rgba(255,0,80,0.35)' : (i % 3 === 1 ? 'rgba(0,255,200,0.35)' : 'rgba(255,255,0,0.28)');
      g.fillRect(0, y, w, hh);
    }
  }
}