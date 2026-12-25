const nodes = [];

export default function pointCloud({ g, w, h, t, analysis, state }) {
  const react = state.reactivity / 0.75;
  const target = Math.round(240 + state.detail * 520);
  const rms = analysis ? analysis.rms : 0.1;

  while (nodes.length < target) {
    nodes.push({
      x: Math.random(), y: Math.random(),
      vx: (Math.random() - 0.5) * 0.002,
      vy: (Math.random() - 0.5) * 0.002,
      hue: Math.random() * 360,
      size: Math.random() * 2.2 + 0.4,
      trail: Math.random() * 40 + 10,
    });
  }
  nodes.length = target;

  g.fillStyle = 'rgba(0,0,0,0.24)';
  g.fillRect(0, 0, w, h);

  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i];
    const bin = Math.floor(Math.abs(n.x) * 255) % 256;
    const energy = analysis ? analysis.bins[bin] : 0.1;

    n.vx += Math.sin(n.y * 8 + t * 2) * 0.00008;
    n.vy += Math.cos(n.x * 8 + t * 2) * 0.00008;
    n.x += n.vx + (energy * 0.004 * react);
    n.y += n.vy + Math.sin(t + n.hue) * 0.0008;

    if (n.x > 1.1) n.x = -0.1;
    if (n.x < -0.1) n.x = 1.1;
    if (n.y > 1.1) n.y = -0.1;
    if (n.y < -0.1) n.y = 1.1;

    const px = n.x * w;
    const py = n.y * h;

    // long silk trails
    const tx = px - Math.cos(n.hue + t) * n.trail * (1 + energy * 3 * react);
    const ty = py - Math.sin(n.hue * 0.7 + t) * n.trail * 0.4;

    const grad = g.createLinearGradient(px, py, tx, ty);
    grad.addColorStop(0, `hsla(${(n.hue + t * 40) % 360},90%,65%,${0.45 + energy * 0.5})`);
    grad.addColorStop(1, 'rgba(0,0,0,0)');

    g.strokeStyle = grad;
    g.lineWidth = n.size * (0.6 + energy * 1.8 * react);
    g.beginPath();
    g.moveTo(px, py);
    g.lineTo(tx, ty);
    g.stroke();

    // sparkling node
    g.beginPath();
    g.arc(px, py, n.size * (0.8 + energy * 2.2), 0, Math.PI * 2);
    g.fillStyle = `hsl(${(n.hue + 180) % 360},100%,75%)`;
    g.globalAlpha = 0.5 + energy * 0.5;
    if (state.bloom && energy > 0.35) {
      g.shadowColor = g.fillStyle;
      g.shadowBlur = state.glow * 26;
    }
    g.fill();
  }
  g.globalAlpha = 1;
  g.shadowBlur = 0;

  // horizontal glitch scan streaks
  const streaks = Math.round(rms * 40 * react);
  for (let i = 0; i < streaks; i++) {
    const y = Math.random() * h;
    const x = Math.random() * w;
    const len = 40 + Math.random() * w * 0.4;
    g.fillStyle = i % 2 ? state.primary : state.secondary;
    g.globalAlpha = 0.08 + rms * 0.25;
    g.fillRect(x, y, len, 1.5);
  }
  g.globalAlpha = 1;
}