// src/visualizers/pang-marta.js
// Saturated mosaic color-block grid eaten by organic dark metaballs.
// Randomness controls palette shifts, blob positions, tile sizes, and
// the layout of the block grid.

import { makeSeed, makeRng, pick } from './seed-utils.js';

let cachedSeed = 0, cachedRandomness = -1, cachedSalt = 0;
let cachedTiles = [], cachedBlobs = [];

const BASE_COLORS = [
  '#00d4ff', '#0066ff', '#ff1e00', '#ff8a00',
  '#f2e600', '#6bff00', '#8800ff', '#ff00c8',
  '#ffffff', '#002266', '#8b0000', '#1a1a1a',
];

function buildTiles(rng, w, h, randomness) {
  const cols = 4 + Math.floor(rng() * 4);
  const rows = Math.max(6, Math.round(cols * (h / w)));
  const cw = w / cols, ch = h / rows;
  const tiles = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      tiles.push({
        x: c * cw, y: r * ch, w: cw, h: ch,
        color: pick(rng, BASE_COLORS),
        phase: rng() * 6.28,
        freqBin: Math.floor(rng() * 256),
        drift: (rng() - 0.5) * 40 * randomness,
        pulseRate: 1.5 + rng() * 2,
      });
    }
  }
  return tiles;
}

function buildBlobs(rng, w, h, randomness) {
  const count = 10 + Math.floor(randomness * 12);
  const blobs = [];
  for (let i = 0; i < count; i++) {
    blobs.push({
      x: rng() * w,
      y: rng() * h,
      r: (70 + rng() * 180) * (1 + randomness * 0.4),
      vx: (rng() - 0.5) * 0.4,
      vy: (rng() - 0.5) * 0.4,
      phase: rng() * 6.28,
      lobes: 8 + Math.floor(rng() * 8),
    });
  }
  return blobs;
}

export default function pangMarta({ g, w, h, t, analysis, state }) {
  const react = state.reactivity / 0.75;
  const randomness = Math.max(0, Math.min(1, state.randomness));
  const seed = makeSeed('pang-marta', state, analysis);

  if (seed !== cachedSeed || randomness !== cachedRandomness || state.variationSalt !== cachedSalt) {
    cachedSeed = seed;
    cachedRandomness = randomness;
    cachedSalt = state.variationSalt;
    const rng = makeRng(seed);
    cachedTiles = buildTiles(rng, w, h, randomness);
    cachedBlobs = buildBlobs(rng, w, h, randomness);
  }

  g.fillStyle = '#000';
  g.fillRect(0, 0, w, h);

  // mosaic blocks
  for (const tile of cachedTiles) {
    const e = analysis ? analysis.bins[tile.freqBin] : 0.2;
    const pulse = 0.55 + 0.45 * Math.sin(t * tile.pulseRate + tile.phase);
    const brightness = 0.35 + e * 0.9 * react * pulse;
    g.globalAlpha = Math.min(1, brightness);
    g.fillStyle = tile.color;
    const dx = Math.sin(t * 1.1 + tile.phase) * e * 30 * react + tile.drift;
    const dy = Math.cos(t * 0.9 + tile.phase) * e * 30 * react;
    g.fillRect(tile.x + dx, tile.y + dy, tile.w + 1, tile.h + 1);
  }
  g.globalAlpha = 1;

  // organic dark voids
  for (const blob of cachedBlobs) {
    blob.x += blob.vx * (1 + (analysis ? analysis.low : 0.2) * 4 * react);
    blob.y += blob.vy * (1 + (analysis ? analysis.low : 0.2) * 4 * react);
    if (blob.x < -blob.r) blob.x = w + blob.r;
    if (blob.x > w + blob.r) blob.x = -blob.r;
    if (blob.y < -blob.r) blob.y = h + blob.r;
    if (blob.y > h + blob.r) blob.y = -blob.r;

    const e = 0.4 + (analysis ? analysis.mid : 0.2) * 0.8 * react;
    const rr = blob.r * (0.6 + 0.4 * Math.sin(t * 1.7 + blob.phase) + e * 0.5);

    g.beginPath();
    for (let i = 0; i <= blob.lobes; i++) {
      const a = (i / blob.lobes) * Math.PI * 2;
      const noise = Math.sin(a * 3 + t * 2 + blob.phase) * 0.18 + Math.sin(a * 5 - t * 3) * 0.1;
      const r = rr * (1 + noise);
      const px = blob.x + Math.cos(a) * r;
      const py = blob.y + Math.sin(a) * r * 0.7;
      i === 0 ? g.moveTo(px, py) : g.lineTo(px, py);
    }
    g.closePath();
    g.fillStyle = '#000';
    g.fill();

    // chromatic fringe
    g.strokeStyle = '#ff1e00'; g.lineWidth = 3; g.stroke();
    g.strokeStyle = '#00d4ff'; g.lineWidth = 2; g.stroke();
  }

  // light bloom swirls
  g.save();
  g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 5; i++) {
    const cx = (Math.sin(t * 0.7 + i * 1.3) * 0.5 + 0.5) * w;
    const cy = (Math.cos(t * 0.6 + i * 0.9) * 0.5 + 0.5) * h;
    const rad = 80 + i * 60 + (analysis ? analysis.high : 0.2) * 180 * react;
    const grad = g.createRadialGradient(cx, cy, 0, cx, cy, rad);
    const hue = (i * 60 + t * 40) % 360;
    grad.addColorStop(0, `hsla(${hue},100%,60%,${0.25 + (analysis ? analysis.rms : 0.1) * 0.6})`);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad;
    g.beginPath(); g.arc(cx, cy, rad, 0, Math.PI * 2); g.fill();
  }
  g.restore();

  // scanlines
  g.fillStyle = 'rgba(0,0,0,0.22)';
  for (let y = 0; y < h; y += 3) g.fillRect(0, y, w, 1);
}