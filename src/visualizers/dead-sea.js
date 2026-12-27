// src/visualizers/dead-sea.js
// Evangelion Dead Sea Scrolls / galactic wireframe astrolabe visualizer
// (reactive + randomized).

import { makeSeed, makeRng, pick } from './seed-utils.js';

let cachedSeed = 0, cachedRandomness = -1, cachedSalt = 0;
let cachedPlan = null;

const CALLOUT_NAMES = [
  'TOWARDS GALACTIC STATION',
  'TOWARDS GALACTIC CENTRE',
  'EXELION-02',
  'GANTZ-09',
  'DEUTERON-2',
  'PERIODIC-88',
  'DANANG-01',
  'LILITH-06',
  'ADAM-01',
  'SEPHIRA-04',
];

function buildPlan(rng, w, h, randomness) {
  const nums = [
    `${10 + Math.floor(rng() * 89)}:${10 + Math.floor(rng() * 89)}-${100 + Math.floor(rng() * 899)}`,
    `${10 + Math.floor(rng() * 89)}:${10 + Math.floor(rng() * 89)}-${100 + Math.floor(rng() * 899)}`,
    `${10 + Math.floor(rng() * 89)}:${10 + Math.floor(rng() * 89)}-${100 + Math.floor(rng() * 899)}`,
  ];

  const ringDensity = 10 + Math.floor(rng() * 8);
  const tiltX = (rng() - 0.5) * 0.5;
  const tiltY = (rng() - 0.5) * 0.4;

  // organic magenta/red/orange/purple continent-like carrier blobs
  const blobs = [];
  const blobCount = 6 + Math.floor(randomness * 10);
  for (let i = 0; i < blobCount; i++) {
    const side = rng() > 0.5 ? 1 : -1;
    blobs.push({
      x: (0.08 + rng() * 0.84) * w,
      y: (0.1 + rng() * 0.82) * h,
      rx: 30 + rng() * 90,
      ry: 12 + rng() * 34,
      hue: pick(rng, [335, 350, 15, 30, 280, 305]),
      freqBin: Math.floor(rng() * 256),
      phase: rng() * 6.28,
      label: pick(rng, CALLOUT_NAMES),
      side,
    });
  }

  // callout labels
  const callouts = [];
  const calloutCount = 4 + Math.floor(rng() * 5);
  for (let i = 0; i < calloutCount; i++) {
    callouts.push({
      text: pick(rng, CALLOUT_NAMES),
      x: (0.08 + rng() * 0.84) * w,
      y: (0.12 + rng() * 0.76) * h,
      side: rng() > 0.5 ? 'right' : 'left',
    });
  }

  // small satellite orbits
  const orbits = [];
  const orbitCount = 3 + Math.floor(rng() * 3);
  for (let i = 0; i < orbitCount; i++) {
    orbits.push({
      rx: 0.26 + rng() * 0.22,
      ry: 0.14 + rng() * 0.18,
      rot: (rng() - 0.5) * 1.2,
      speed: (rng() > 0.5 ? 1 : -1) * (0.3 + rng() * 0.6),
      phase: rng() * 6.28,
      hue: pick(rng, [32, 45, 20, 50, 15]),
    });
  }

  return { nums, ringDensity, tiltX, tiltY, blobs, callouts, orbits };
}

export default function deadSea({ g, w, h, t, analysis, state }) {
  const react = state.reactivity / 0.75;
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
  const mid = analysis ? analysis.mid : 0.2;
  const high = analysis ? analysis.high : 0.2;

  const cx = w * 0.48;
  const cy = h * 0.47;
  const coreR = Math.min(w, h) * (0.27 + rms * 0.04 * react);

  // 1. Pure black backdrop
  g.fillStyle = '#000000';
  g.fillRect(0, 0, w, h);

  // 2. Organic magenta/red/orange/purple parchment blotches (background layer)
  for (const b of cachedPlan.blobs) {
    const e = analysis ? analysis.bins[b.freqBin] : 0.2;
    const pulse = 1 + 0.14 * Math.sin(t * 1.8 + b.phase) + e * 0.35 * react;

    g.save();
    g.translate(b.x + Math.sin(t * 0.7 + b.phase) * 12, b.y + Math.cos(t * 0.6 + b.phase) * 8);
    g.rotate(Math.sin(b.phase) * 0.3 + t * 0.1);
    g.fillStyle = `hsla(${b.hue}, 82%, 52%, ${0.55 + e * 0.35})`;
    g.beginPath();
    const pts = 10;
    for (let i = 0; i <= pts; i++) {
      const a = (i / pts) * Math.PI * 2;
      const n = 0.75 + 0.35 * Math.sin(a * 3 + b.phase) + 0.15 * Math.cos(a * 5 + t);
      const px = Math.cos(a) * b.rx * pulse * n;
      const py = Math.sin(a) * b.ry * pulse * n;
      i === 0 ? g.moveTo(px, py) : g.lineTo(px, py);
    }
    g.closePath();
    g.fill();

    // inner bright highlight
    g.fillStyle = `hsla(${(b.hue + 20) % 360}, 95%, 68%, ${0.35 + e * 0.4})`;
    g.beginPath();
    g.ellipse(0, 0, b.rx * 0.45, b.ry * 0.45, 0, 0, Math.PI * 2);
    g.fill();
    g.restore();
  }

  // 3. Golden wireframe galactic sphere (nested latitude/longitude + inner cores)
  g.save();
  g.translate(cx, cy);

  // Warm golden glow aura behind sphere
  const aura = g.createRadialGradient(0, 0, coreR * 0.2, 0, 0, coreR * 1.25);
  aura.addColorStop(0, `rgba(255, 190, 40, ${0.28 + low * 0.25})`);
  aura.addColorStop(0.65, 'rgba(255, 130, 10, 0.12)');
  aura.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = aura;
  g.beginPath();
  g.arc(0, 0, coreR * 1.25, 0, Math.PI * 2);
  g.fill();

  g.rotate(cachedPlan.tiltX);
  g.strokeStyle = '#ffae1a';
  g.shadowColor = '#ff9900';
  g.shadowBlur = 10 + high * 16 * react;

  // Outer longitude rings (ellipses)
  const lonCount = cachedPlan.ringDensity;
  for (let i = 0; i < lonCount; i++) {
    const f = (i / (lonCount - 1)) * 2 - 1; // -1 .. 1
    const rx = coreR * Math.sqrt(Math.max(0.02, 1 - f * f));
    g.lineWidth = 1.2 + (i % 2 === 0 ? 0.6 : 0);
    g.globalAlpha = 0.55 + 0.35 * (1 - Math.abs(f));
    g.beginPath();
    g.ellipse(0, f * coreR, rx, coreR * 0.22, 0, 0, Math.PI * 2);
    g.stroke();
  }

  // Latitude rings (full circles + tilted equator belts)
  const latCount = Math.round(lonCount * 0.8);
  for (let i = 1; i <= latCount; i++) {
    const f = i / (latCount + 1);
    const rr = coreR * Math.sin(f * Math.PI);
    const yOff = (f * 2 - 1) * coreR;
    g.lineWidth = 1.1;
    g.globalAlpha = 0.45;
    g.beginPath();
    g.arc(0, yOff * 0.4, rr, 0, Math.PI * 2);
    g.stroke();
  }

  // Equator bright ring + inner nested core spheres
  g.globalAlpha = 0.95;
  g.lineWidth = 2.4;
  g.beginPath();
  g.ellipse(0, 0, coreR * 1.02, coreR * 0.24, 0, 0, Math.PI * 2);
  g.stroke();

  // nested inner sphere shells
  for (const scale of [0.72, 0.48, 0.26]) {
    const r2 = coreR * scale * (1 + Math.sin(t * 3 + scale * 10) * 0.025 * react);
    g.beginPath();
    g.arc(0, 0, r2, 0, Math.PI * 2);
    g.lineWidth = 1.5;
    g.globalAlpha = 0.8;
    g.stroke();

    // inner lat/lon
    for (let k = -2; k <= 2; k++) {
      g.beginPath();
      g.ellipse(0, k * r2 * 0.35, r2 * 0.85, r2 * 0.15, 0, 0, Math.PI * 2);
      g.globalAlpha = 0.45;
      g.stroke();
    }
  }

  // outer ring boundary
  g.globalAlpha = 0.85;
  g.lineWidth = 2;
  g.beginPath();
  g.arc(0, 0, coreR * 1.03, 0, Math.PI * 2);
  g.stroke();

  g.shadowBlur = 0;
  g.globalAlpha = 1;
  g.restore();

  // 4. Satellite orbital ellipses & bright markers
  g.save();
  g.translate(cx, cy);
  for (const o of cachedPlan.orbits) {
    const rx = o.rx * w * (1 + low * 0.06 * react);
    const ry = o.ry * h;

    g.save();
    g.rotate(o.rot + t * 0.08 * o.speed);
    g.strokeStyle = `hsla(${o.hue}, 95%, 58%, 0.7)`;
    g.lineWidth = 2.2;
    g.beginPath();
    g.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    g.stroke();

    // orbiting satellite node
    const a = t * o.speed + o.phase;
    const sx = Math.cos(a) * rx;
    const sy = Math.sin(a) * ry;
    g.fillStyle = '#fff2a8';
    g.beginPath();
    g.arc(sx, sy, 4 + rms * 8 * react, 0, Math.PI * 2);
    g.fill();
    g.restore();
  }
  g.restore();

  // 5. Top-right 3-row numeric telemetry (amber 7-seg style)
  g.save();
  g.fillStyle = '#ffba28';
  g.font = 'bold ' + Math.round(w * 0.028) + 'px ui-monospace,SFMono-Regular,Menlo,monospace';
  g.textAlign = 'right';
  const tx = w - w * 0.04;
  const startY = h * 0.14;
  cachedPlan.nums.forEach((n, i) => {
    g.globalAlpha = 0.82 + 0.18 * Math.sin(t * 3 + i);
    g.fillText(n, tx, startY + i * h * 0.06);
  });
  g.restore();

  // 6. Callout leader lines + orange text tags (left & right sides)
  g.save();
  g.font = 'bold ' + Math.round(w * 0.011) + 'px ui-monospace,monospace';
  g.textAlign = 'left';

  for (const c of cachedPlan.callouts) {
    const ax = c.side === 'left' ? w * 0.04 : w * 0.66;
    const ay = c.y;

    // leader elbow
    g.strokeStyle = '#ffa020';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(c.x, c.y);
    g.lineTo(c.x + (c.side === 'left' ? -40 : 40), c.y);
    g.lineTo(ax + (c.side === 'left' ? 140 : 0), ay);
    g.stroke();

    // node dot
    g.fillStyle = '#ff6a1a';
    g.beginPath();
    g.arc(c.x, c.y, 4, 0, Math.PI * 2);
    g.fill();

    // text
    const lines = c.text.split(' ');
    g.fillStyle = '#ffb84d';
    let ty = ay - 10;
    for (const word of lines) {
      g.fillText(word, ax, ty);
      ty += w * 0.014;
    }
  }
  g.restore();

  // 7. Bottom-left crosshatch grid box (amber outline + diagonal mesh)
  const gx = w * 0.035;
  const gy = h * 0.80;
  const gw = w * 0.34;
  const gh = h * 0.15;

  g.save();
  g.beginPath();
  g.rect(gx, gy, gw, gh);
  g.clip();
  g.strokeStyle = '#ff9d1a';
  g.lineWidth = 1.2;
  // diagonal crosshatch
  for (let x = -gh; x < gw + gh; x += 8) {
    g.beginPath();
    g.moveTo(gx + x, gy);
    g.lineTo(gx + x + gh, gy + gh);
    g.stroke();
  }
  for (let x = -gh; x < gw + gh; x += 8) {
    g.beginPath();
    g.moveTo(gx + x + gh, gy);
    g.lineTo(gx + x, gy + gh);
    g.stroke();
  }
  // top tick ruler
  g.fillStyle = '#ffba28';
  for (let x = 0; x < gw; x += 12) {
    g.fillRect(gx + x, gy, 4, 6 + (analysis ? analysis.rms * 10 : 3));
  }
  g.restore();

  g.strokeStyle = '#ffae28';
  g.lineWidth = 2.5;
  g.strokeRect(gx, gy, gw, gh);

  // 8. Subtle CRT scanlines + transient flash
  g.fillStyle = 'rgba(0,0,0,0.16)';
  for (let y = 0; y < h; y += 3) g.fillRect(0, y, w, 1);

  if (high > 0.45 || rms > 0.3) {
    g.fillStyle = `rgba(255, 190, 60, ${Math.min(0.14, rms * 0.25)})`;
    g.fillRect(0, 0, w, h);
  }
}