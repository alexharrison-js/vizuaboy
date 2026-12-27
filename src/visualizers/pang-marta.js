// src/visualizers/pang-marta.js
// Saturated mosaic color-block grid eaten by dark cellular metaballs
// + chromatic acid fringes + CRT scanlines (inspired by @pang.marta on IG).
// FIXED: tiles no longer drift/rotate with time; blobs move only at
// state.motion > 0. Color Lab aware.

import { makeSeed, makeRng, pick } from './seed-utils.js';

let cachedSeed = 0, cachedRandomness = -1, cachedSalt = 0;
let cachedTiles = [], cachedBlobs = [];

const BASE_COLORS = [
  '#00d4ff', '#0066ff', '#ff1e00', '#ff8a00',
  '#f2e600', '#6bff00', '#8800ff', '#ff00c8',
  '#ffffff', '#002266', '#8b0000', '#1a1a1a',
];

function buildTiles(rng, w, h) {
  const cols = 5 + Math.floor(rng() * 3);
  const rows = Math.max(7, Math.round(cols * (h / w)));
  const cw = w / cols, ch = h / rows;
  const tiles = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      tiles.push({
        x: c * cw, y: r * ch, w: cw, h: ch,
        color: pick(rng, BASE_COLORS),
        phase: rng() * 6.28,
        freqBin: Math.floor(rng() * 256),
        pulseRate: 1.4 + rng() * 1.8,
      });
    }
  }
  return tiles;
}

function buildBlobs(rng, w, h, randomness) {
  const count = 8 + Math.floor(randomness * 10);
  const blobs = [];
  for (let i = 0; i < count; i++) {
    blobs.push({
      x: rng() * w,
      y: rng() * h,
      r: (70 + rng() * 180) * (0.8 + randomness * 0.4),
      vx: (rng() - 0.5) * 0.25,
      vy: (rng() - 0.5) * 0.25,
      phase: rng() * 6.28,
      lobes: 8 + Math.floor(rng() * 8),
      freqBin: Math.floor(rng() * 256),
    });
  }
  return blobs;
}

export default function pangMarta({ g, w, h, t, analysis, state }) {
  const react = state.reactivity / 0.75;
  const motion = state.motion;
  const randomness = Math.max(0, Math.min(1, state.randomness));
  const seed = makeSeed('pang-marta', state, analysis);

  if (seed !== cachedSeed || randomness !== cachedRandomness || state.variationSalt !== cachedSalt) {
    cachedSeed = seed;
    cachedRandomness = randomness;
    cachedSalt = state.variationSalt;
    const rng = makeRng(seed);
    cachedTiles = buildTiles(rng, w, h);
    cachedBlobs = buildBlobs(rng, w, h, randomness);
  }

  const custom = state.paletteName === null || state.paletteName !== 'ember';
  const cBg = custom && state.bg !== '#101116' ? state.bg : '#000000';

  g.fillStyle = cBg;
  g.fillRect(0, 0, w, h);

  // 1. Mosaic blocks — STATIC positions, only brightness pulses with audio
  for (const tile of cachedTiles) {
    const e = analysis ? analysis.bins[tile.freqBin] : 0.2;
    const pulse = 0.6 + 0.4 * Math.sin(t * tile.pulseRate + tile.phase);
    const brightness = 0.35 + e * 0.85 * react * pulse;

    g.fillStyle = custom ? state.primary : tile.color;
    g.globalAlpha = Math.min(1, brightness);
    g.fillRect(tile.x, tile.y, tile.w + 1, tile.h + 1);
  }
  g.globalAlpha = 1;

  // 2. Organic dark voids — move only when motion > 0
  for (const blob of cachedBlobs) {
    if (motion > 0.001) {
      blob.x += blob.vx * motion * (1 + (analysis ? analysis.low : 0.2) * 3 * react);
      blob.y += blob.vy * motion * (1 + (analysis ? analysis.low : 0.2) * 3 * react);
      if (blob.x < -blob.r) blob.x = w + blob.r;
      if (blob.x > w + blob.r) blob.x = -blob.r;
      if (blob.y < -blob.r) blob.y = h + blob.r;
      if (blob.y > h + blob.r) blob.y = -blob.r;
    }

    const e = analysis ? analysis.bins[blob.freqBin] : 0.2;
    const pulse = 0.6 + 0.4 * Math.sin(t * 1.4 + blob.phase) * motion + e * 0.4 * react;
    const rr = blob.r * pulse;

    g.beginPath();
    for (let i = 0; i <= blob.lobes; i++) {
      const a = (i / blob.lobes) * Math.PI * 2;
      const noise = Math.sin(a * 3 + blob.phase) * 0.18 + Math.sin(a * 5 + t * 0.6 * motion) * 0.08;
      const r = rr * (1 + noise);
      const px = blob.x + Math.cos(a) * r;
      const py = blob.y + Math.sin(a) * r * 0.7;
      i === 0 ? g.moveTo(px, py) : g.lineTo(px, py);
    }
    g.closePath();
    g.fillStyle = cBg;
    g.fill();

    g.strokeStyle = custom ? state.primary : '#ff1e00';
    g.lineWidth = 3; g.stroke();
    g.strokeStyle = custom ? state.secondary : '#00d4ff';
    g.lineWidth = 2; g.stroke();
  }

  // 3. Light bloom swirls (slow, motion-gated)
  g.save();
  g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 5; i++) {
    const cx = (Math.sin(t * 0.5 * motion + i * 1.3) * 0.5 + 0.5) * w;
    const cy = (Math.cos(t * 0.45 * motion + i * 0.9) * 0.5 + 0.5) * h;
    const rad = 80 + i * 60 + (analysis ? analysis.high : 0.2) * 180 * react;
    const grad = g.createRadialGradient(cx, cy, 0, cx, cy, rad);
    const hue = custom ? null : (i * 60 + t * 30) % 360;
    if (custom) {
      grad.addColorStop(0, state.primary);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
    } else {
      grad.addColorStop(0, `hsla(${hue},100%,60%,${0.25 + (analysis ? analysis.rms : 0.1) * 0.6})`);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
    }
    g.fillStyle = grad;
    g.beginPath(); g.arc(cx, cy, rad, 0, Math.PI * 2); g.fill();
  }
  g.restore();

  // 4. Scanlines
  g.fillStyle = 'rgba(0,0,0,0.22)';
  for (let y = 0; y < h; y += 3) g.fillRect(0, y, w, 1);

  // 5. Occasional glitch bars on snare
  if (analysis && analysis.high > 0.45) {
    for (let i = 0; i < 4; i++) {
      const y = Math.random() * h;
      g.fillStyle = i % 2 === 0 ? '#ffffff' : (custom ? state.secondary : '#00d4ff');
      g.globalAlpha = 0.35;
      g.fillRect(0, y, w, 3);
    }
    g.globalAlpha = 1;
  }
}