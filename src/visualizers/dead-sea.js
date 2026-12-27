// src/visualizers/dead-sea.js
// Evangelion Dead Sea Scrolls galactic map. Motion now strictly respects
// state.motion (0 = still), landmasses don't spin, sphere breathing is
// audio-driven with tiny amplitude. Color Lab aware.

import { makeSeed, makeRng, pick } from './seed-utils.js';

let cachedSeed = 0, cachedRandomness = -1, cachedSalt = 0;
let cachedPlan = null;

const CALLOUT_TEXTS = [
  'TOWARDS GALACTIC STATION', 'TOWARDS GALACTIC CENTRE',
  'EXELION-02', 'GANTZ-09', 'DEUTERON-2', 'PERIODIC-88',
  'DANANG-01', 'LILITH-06', 'ADAM-01', 'SEPHIRA-04',
  'CF-16-P', 'CF-64 AA', '1830-91',
];

function buildPlan(rng, w, h, randomness) {
  const nums = [
    `${10 + Math.floor(rng() * 89)}:${10 + Math.floor(rng() * 89)}-${100 + Math.floor(rng() * 899)}`,
    `${10 + Math.floor(rng() * 89)}:${10 + Math.floor(rng() * 89)}-${100 + Math.floor(rng() * 899)}`,
    `${10 + Math.floor(rng() * 89)}:${10 + Math.floor(rng() * 89)}-${100 + Math.floor(rng() * 899)}`,
  ];
  const ringDensity = 12 + Math.floor(rng() * 8);
  const tilt = (rng() - 0.5) * 0.25;

  const landmasses = [];
  const baseCount = 8 + Math.floor(randomness * 8);
  for (let i = 0; i < baseCount; i++) {
    const angle = (i / baseCount) * Math.PI * 2 + rng() * 0.5;
    const dist = 0.30 + rng() * 0.20;
    landmasses.push({
      x: w * 0.5 + Math.cos(angle) * w * dist,
      y: h * 0.5 + Math.sin(angle) * h * dist * 0.9,
      rx: 40 + rng() * 80,
      ry: 18 + rng() * 32,
      hue: 340 + rng() * 25,
      phase: rng() * 6.28,
      freqBin: Math.floor(rng() * 256),
      label: pick(rng, CALLOUT_TEXTS),
      leaderSide: rng() > 0.5 ? 'right' : 'left',
      rot: (rng() - 0.5) * 0.6,
    });
  }

  const orbits = [];
  const orbitCount = 3 + Math.floor(rng() * 2);
  for (let i = 0; i < orbitCount; i++) {
    orbits.push({
      rx: 0.28 + rng() * 0.16,
      ry: 0.14 + rng() * 0.14,
      rot: (rng() - 0.5) * 1.0,
      speed: (rng() > 0.5 ? 1 : -1) * (0.15 + rng() * 0.25),
      phase: rng() * 6.28,
    });
  }

  return { nums, ringDensity, tilt, landmasses, orbits };
}

export default function deadSea({ g, w, h, t, analysis, state }) {
  const react = state.reactivity / 0.75;
  const motion = state.motion; // 0..1
  const randomness = Math.max(0, Math.min(1, state.randomness));
  const seed = makeSeed('dead-sea', state, analysis);

  if (seed !== cachedSeed || randomness !== cachedRandomness || state.variationSalt !== cachedSalt) {
    cachedSeed = seed;
    cachedRandomness = randomness;
    cachedSalt = state.variationSalt;
    cachedPlan = buildPlan(makeRng(seed), w, h, randomness);
  }

  const rms = analysis ? analysis.rms : 0.15;
  const low = analysis ? analysis.low : 0.2;
  const high = analysis ? analysis.high : 0.2;

  const custom = state.paletteName === null || state.paletteName !== 'ember';
  const cGold   = custom ? state.primary   : '#ffae1a';
  const cAccent = custom ? state.secondary : '#ff5a2a';
  const cBg     = custom && state.bg !== '#101116' ? state.bg : '#000000';
  const cAmber  = custom ? state.primary   : '#ffba28';

  const cx = w * 0.48, cy = h * 0.47;
  const coreR = Math.min(w, h) * (0.27 + rms * 0.02 * react); // smaller breathing

  g.fillStyle = cBg;
  g.fillRect(0, 0, w, h);

  // 1. Landmass carriers — motion-gated, no spinning
  for (const b of cachedPlan.landmasses) {
    const e = analysis ? analysis.bins[b.freqBin] : 0.2;
    const pulse = 1 + 0.05 * Math.sin(t * 1.2 + b.phase) * motion + e * 0.12 * react;
    const driftAmp = 12 * motion; // 0 when motion = 0
    g.save();
    g.translate(
      b.x + Math.sin(t * 0.4 + b.phase) * driftAmp,
      b.y + Math.cos(t * 0.35 + b.phase) * driftAmp * 0.7
    );
    // rotation is fixed per-seed, NOT tied to time
    g.rotate(b.rot);

    g.fillStyle = custom ? cAccent : `hsla(${b.hue}, 82%, 52%, ${0.55 + e * 0.35})`;
    g.globalAlpha = custom ? (0.55 + e * 0.4) : 1;
    g.beginPath();
    for (let i = 0; i <= 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const n = 0.75 + 0.35 * Math.sin(a * 3 + b.phase) + 0.15 * Math.cos(a * 5);
      const px = Math.cos(a) * b.rx * pulse * n;
      const py = Math.sin(a) * b.ry * pulse * n;
      i === 0 ? g.moveTo(px, py) : g.lineTo(px, py);
    }
    g.closePath(); g.fill();
    g.globalAlpha = 1;

    g.fillStyle = cAccent;
    g.globalAlpha = 0.35 + e * 0.4;
    g.beginPath(); g.ellipse(0, 0, b.rx * 0.45, b.ry * 0.45, 0, 0, Math.PI * 2); g.fill();
    g.globalAlpha = 1;
    g.restore();
  }

  // 2. Golden wireframe galactic sphere
  g.save();
  g.translate(cx, cy);

  const aura = g.createRadialGradient(0, 0, coreR * 0.2, 0, 0, coreR * 1.25);
  aura.addColorStop(0, cGold);
  aura.addColorStop(0.65, 'rgba(0,0,0,0)');
  aura.addColorStop(1, 'rgba(0,0,0,0)');
  g.globalAlpha = 0.22 + low * 0.18;
  g.fillStyle = aura;
  g.beginPath(); g.arc(0, 0, coreR * 1.25, 0, Math.PI * 2); g.fill();
  g.globalAlpha = 1;

  g.rotate(cachedPlan.tilt);
  g.strokeStyle = cGold;
  g.shadowColor = cGold;
  g.shadowBlur = 8 + high * 12 * react;

  const lonCount = cachedPlan.ringDensity;
  for (let i = 0; i < lonCount; i++) {
    const f = (i / (lonCount - 1)) * 2 - 1;
    const rx = coreR * Math.sqrt(Math.max(0.02, 1 - f * f));
    g.lineWidth = 1.2 + (i % 2 === 0 ? 0.6 : 0);
    g.globalAlpha = 0.55 + 0.35 * (1 - Math.abs(f));
    g.beginPath();
    g.ellipse(0, f * coreR, rx, coreR * 0.22, 0, 0, Math.PI * 2);
    g.stroke();
  }

  const latCount = Math.round(lonCount * 0.8);
  for (let i = 1; i <= latCount; i++) {
    const f = i / (latCount + 1);
    const rr = coreR * Math.sin(f * Math.PI);
    const yOff = (f * 2 - 1) * coreR;
    g.lineWidth = 1.1;
    g.globalAlpha = 0.45;
    g.beginPath(); g.arc(0, yOff * 0.4, rr, 0, Math.PI * 2); g.stroke();
  }

  g.globalAlpha = 0.95; g.lineWidth = 2.4;
  g.beginPath(); g.ellipse(0, 0, coreR * 1.02, coreR * 0.24, 0, 0, Math.PI * 2); g.stroke();

  for (const scale of [0.72, 0.48, 0.26]) {
    const r2 = coreR * scale * (1 + Math.sin(t * 1.8 + scale * 10) * 0.012 * motion * react);
    g.beginPath(); g.arc(0, 0, r2, 0, Math.PI * 2);
    g.lineWidth = 1.5; g.globalAlpha = 0.8; g.stroke();
    for (let k = -2; k <= 2; k++) {
      g.beginPath(); g.ellipse(0, k * r2 * 0.35, r2 * 0.85, r2 * 0.15, 0, 0, Math.PI * 2);
      g.globalAlpha = 0.45; g.stroke();
    }
  }

  g.globalAlpha = 0.85; g.lineWidth = 2;
  g.beginPath(); g.arc(0, 0, coreR * 1.03, 0, Math.PI * 2); g.stroke();

  g.shadowBlur = 0; g.globalAlpha = 1;
  g.restore();

  // 3. Satellite orbits — orbit speed scaled by motion (0 = still)
  g.save();
  g.translate(cx, cy);
  for (const o of cachedPlan.orbits) {
    const rx = o.rx * w * (1 + low * 0.03 * react);
    const ry = o.ry * h;
    g.save();
    g.rotate(o.rot + (motion > 0 ? t * 0.04 * o.speed * motion : 0));
    g.strokeStyle = cGold; g.globalAlpha = 0.65; g.lineWidth = 2.2;
    g.beginPath(); g.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2); g.stroke();
    g.globalAlpha = 1;

    const a = t * o.speed * (0.15 + motion * 0.85) + o.phase;
    g.fillStyle = cAmber;
    g.beginPath(); g.arc(Math.cos(a) * rx, Math.sin(a) * ry, 4 + rms * 6 * react, 0, Math.PI * 2); g.fill();
    g.restore();
  }
  g.restore();

  // 4. Top-right numeric telemetry
  g.save();
  g.fillStyle = cAmber;
  g.font = 'bold ' + Math.round(w * 0.028) + 'px ui-monospace,SFMono-Regular,Menlo,monospace';
  g.textAlign = 'right';
  cachedPlan.nums.forEach((n, i) => {
    g.globalAlpha = 0.85 + 0.15 * Math.sin(t * 2 + i);
    g.fillText(n, w - w * 0.04, h * 0.14 + i * h * 0.06);
  });
  g.globalAlpha = 1;
  g.restore();

  // 5. Callouts + leader lines
  g.save();
  g.font = 'bold ' + Math.round(w * 0.011) + 'px ui-monospace,monospace';
  g.textAlign = 'left';
  for (const b of cachedPlan.landmasses.slice(0, 8)) {
    const ax = b.leaderSide === 'left' ? w * 0.04 : w * 0.66;
    g.strokeStyle = cGold; g.lineWidth = 2;
    g.beginPath();
    g.moveTo(b.x, b.y);
    g.lineTo(b.x + (b.leaderSide === 'left' ? -40 : 40), b.y);
    g.lineTo(ax + (b.leaderSide === 'left' ? 140 : 0), b.y);
    g.stroke();

    g.fillStyle = cAccent;
    g.beginPath(); g.arc(b.x, b.y, 4, 0, Math.PI * 2); g.fill();

    g.fillStyle = cAmber;
    let ty = b.y - 10;
    for (const word of b.label.split(' ')) {
      g.fillText(word, ax, ty);
      ty += w * 0.014;
    }
  }
  g.restore();

  // 6. Bottom-left crosshatch grid box
  const gx = w * 0.035, gy = h * 0.80, gw = w * 0.34, gh = h * 0.15;
  g.save();
  g.beginPath(); g.rect(gx, gy, gw, gh); g.clip();
  g.strokeStyle = cGold; g.globalAlpha = 0.7; g.lineWidth = 1.2;
  for (let x = -gh; x < gw + gh; x += 8) {
    g.beginPath(); g.moveTo(gx + x, gy); g.lineTo(gx + x + gh, gy + gh); g.stroke();
  }
  for (let x = -gh; x < gw + gh; x += 8) {
    g.beginPath(); g.moveTo(gx + x + gh, gy); g.lineTo(gx + x, gy + gh); g.stroke();
  }
  g.globalAlpha = 1;
  g.fillStyle = cAmber;
  for (let x = 0; x < gw; x += 12) {
    g.fillRect(gx + x, gy, 4, 6 + (analysis ? analysis.rms * 10 * react : 3));
  }
  g.restore();
  g.strokeStyle = cGold; g.lineWidth = 2.5;
  g.strokeRect(gx, gy, gw, gh);

  // 7. Scanlines + flash
  g.fillStyle = 'rgba(0,0,0,0.16)';
  for (let y = 0; y < h; y += 3) g.fillRect(0, y, w, 1);
  if (high > 0.45 || rms > 0.3) {
    g.fillStyle = cGold;
    g.globalAlpha = Math.min(0.14, rms * 0.25);
    g.fillRect(0, 0, w, h);
    g.globalAlpha = 1;
  }
}