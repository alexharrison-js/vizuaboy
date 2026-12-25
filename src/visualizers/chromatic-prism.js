import { mix } from '../palette.js';

export default function chromaticPrism({ g, w, h, t, analysis, state }) {
  const react = state.reactivity / 0.75;
  const rms = analysis ? analysis.rms : 0.1;

  // dark wash
  g.fillStyle = 'rgba(8,10,16,0.86)';
  g.fillRect(0, 0, w, h);

  // vertical streak curtain (left half)
  const streaks = Math.round(90 + state.detail * 140);
  for (let i = 0; i < streaks; i++) {
    const x = (i / streaks) * w * 0.55 + Math.sin(i * 1.7 + t) * 18;
    const binIdx = Math.floor((i / streaks) * 255);
    const v = analysis ? analysis.bins[binIdx] : 0.1;
    const len = h * (0.12 + v * 0.85 * react);
    const y0 = (h - len) * 0.5 + Math.sin(i * 0.3 + t * 2) * 30;

    const hue = (i * 5 + t * 40) % 360;
    g.strokeStyle = `hsla(${hue},100%,68%,${0.12 + v * 0.75})`;
    g.lineWidth = 1 + v * 2.4;
    g.beginPath();
    g.moveTo(x, y0);
    g.lineTo(x + Math.sin(i * 0.2 + t * 3) * 22, y0 + len);
    g.stroke();
  }

  // prism rainbow refraction curves (right half)
  const curves = 26;
  for (let c = 0; c < curves; c++) {
    g.beginPath();
    const baseY = h * 0.16 + c * (h * 0.022);
    for (let x = w * 0.38; x < w; x += 8) {
      const u = (x - w * 0.38) / (w * 0.62);
      const binIdx = Math.floor(u * 255);
      const v = analysis ? analysis.bins[binIdx] : 0;
      const y = baseY +
        Math.sin(u * 8 + t * 1.8 + c * 0.35) * (8 + v * 46 * react) +
        Math.pow(1 - u, 2) * 90 * Math.sin(t * 0.8 + c * 0.15);
      x === w * 0.38 ? g.moveTo(x, y) : g.lineTo(x, y);
    }
    const hue = 180 + c * 7;
    g.strokeStyle = `hsla(${hue},95%,65%,${0.25 + rms * 0.6})`;
    g.lineWidth = 1.2;
    g.stroke();
  }

  // star particles
  const stars = Math.round(160 + state.detail * 260);
  for (let i = 0; i < stars; i++) {
    const px = Math.random() * w;
    const py = Math.random() * h;
    const r = Math.random() * 1.8 + 0.3;
    g.fillStyle = Math.random() > 0.5 ? state.primary : '#ffffff';
    g.globalAlpha = 0.2 + Math.random() * 0.7 * (0.5 + rms);
    g.fillRect(px, py, r, r);
  }
  g.globalAlpha = 1;

  // central split flare
  const cx = w * 0.56;
  const flare = g.createLinearGradient(cx - 120, 0, cx + 120, 0);
  flare.addColorStop(0, 'rgba(255,255,255,0)');
  flare.addColorStop(0.5, `rgba(255,255,255,${0.12 + rms * 0.4})`);
  flare.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = flare;
  g.fillRect(cx - 120, 0, 240, h);
}