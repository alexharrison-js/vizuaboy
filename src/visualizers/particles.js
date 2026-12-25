const particles = [];

export default function particlesVis({ g, w, h, t, analysis, state }) {
  const count = Math.round(100 + state.detail * 500);
  const react = state.reactivity / 0.75;

  while (particles.length < count) {
    particles.push({
      x: Math.random(), y: Math.random(),
      s: Math.random() * 2 + 0.4, p: Math.random() * 7,
    });
  }
  particles.length = count;

  for (let i = 0; i < particles.length; i++) {
    const p = particles[i];
    const v = analysis ? analysis.bins[(i * 7) % 256] : 0.1;
    p.y -= (state.motion * 0.0008 + v * 0.002 * react);
    p.x += Math.sin(t * 0.3 + p.p) * 0.0003;
    if (p.y < 0) p.y = 1;
    if (p.x < 0) p.x = 1;
    if (p.x > 1) p.x = 0;

    g.beginPath();
    g.arc(p.x * w, p.y * h, p.s + v * 8 * react, 0, Math.PI * 2);
    g.fillStyle = i % 5 === 0 ? state.secondary : state.primary;
    g.globalAlpha = 0.25 + v * 0.8;
    if (state.bloom) { g.shadowColor = g.fillStyle; g.shadowBlur = state.glow * 30; }
    g.fill();
  }
  g.globalAlpha = 1;
  g.shadowBlur = 0;
}