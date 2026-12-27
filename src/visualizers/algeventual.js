// src/visualizers/algeventual.js
// Black & white technical schematic matrix + randomness-driven glyphs:
// Mayan/Aztec steppfret & sunstones, Chinese bagua/taotie/cloud-scrolls,
// wild alien crystalline & tendril glyphs.

import { makeSeed, makeRng, blendByRandomness } from './seed-utils.js';

// Each mode caches its last seed so 0% randomness produces a stable world
let cachedSeed = 0;
let cachedRng = null;
let cachedPlan = null;
let cachedSalt = 0;
let cachedRandomness = -1;

// ── GLYPH DRAWING PRIMITIVES ───────────────────────────────

function drawStepFret(g, cx, cy, size, rng, energy) {
  // Mayan/Aztec stepped fret (greca)
  const steps = 3 + Math.floor(rng() * 2);
  const stepLen = size / (steps * 2);
  g.strokeStyle = '#ffffff';
  g.lineWidth = 2;
  g.beginPath();
  let x = cx - size / 2;
  let y = cy - size / 2;
  g.moveTo(x, y);
  for (let i = 0; i < steps; i++) {
    x += stepLen; g.lineTo(x, y);
    y += stepLen; g.lineTo(x, y);
    x += stepLen; g.lineTo(x, y);
    y -= stepLen; g.lineTo(x, y);
  }
  g.stroke();

  // pulse inner square
  if (energy > 0.3) {
    g.fillStyle = '#ffffff';
    g.fillRect(cx - size * 0.1, cy - size * 0.1, size * 0.2, size * 0.2);
  }
}

function drawSunstone(g, cx, cy, radius, rng, energy, t) {
  // Aztec sunstone / calendar wheel
  g.strokeStyle = '#ffffff';
  g.lineWidth = 2;
  g.beginPath(); g.arc(cx, cy, radius, 0, Math.PI * 2); g.stroke();
  g.beginPath(); g.arc(cx, cy, radius * 0.7, 0, Math.PI * 2); g.stroke();

  const rays = 16;
  for (let i = 0; i < rays; i++) {
    const a = (i / rays) * Math.PI * 2 + t * 0.2;
    g.beginPath();
    g.moveTo(cx + Math.cos(a) * radius * 0.7, cy + Math.sin(a) * radius * 0.7);
    g.lineTo(cx + Math.cos(a) * radius, cy + Math.sin(a) * radius);
    g.stroke();
  }

  // central face (two eyes + open jaw)
  const eyeR = radius * 0.12;
  const spread = radius * 0.25;
  g.fillStyle = '#000';
  g.beginPath(); g.arc(cx - spread, cy - eyeR, eyeR, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.arc(cx + spread, cy - eyeR, eyeR, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#fff';
  g.beginPath(); g.arc(cx - spread, cy - eyeR, eyeR * 0.4, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.arc(cx + spread, cy - eyeR, eyeR * 0.4, 0, Math.PI * 2); g.fill();

  // jaw / teeth
  if (energy > 0.25) {
    g.strokeStyle = '#fff';
    g.lineWidth = 2;
    for (let i = 0; i < 6; i++) {
      const x = cx - radius * 0.35 + i * radius * 0.14;
      g.beginPath();
      g.moveTo(x, cy + radius * 0.35);
      g.lineTo(x, cy + radius * 0.55);
      g.stroke();
    }
  }
}

function drawBagua(g, cx, cy, radius, rng, t) {
  // Chinese bagua — 8 trigrams around a circle
  const trigrams = [
    '111', '110', '101', '100', '011', '010', '001', '000',
  ];
  g.save();
  g.translate(cx, cy);
  g.rotate(t * 0.15);
  for (let i = 0; i < 8; i++) {
    g.save();
    g.rotate((i / 8) * Math.PI * 2);
    const tri = trigrams[i];
    for (let j = 0; j < 3; j++) {
      const y = -radius * 0.92 - j * (radius * 0.14);
      g.fillStyle = '#ffffff';
      if (tri[j] === '1') {
        g.fillRect(-radius * 0.22, y, radius * 0.44, radius * 0.06);
      } else {
        g.fillRect(-radius * 0.22, y, radius * 0.16, radius * 0.06);
        g.fillRect(radius * 0.06, y, radius * 0.16, radius * 0.06);
      }
    }
    g.restore();
  }
  g.restore();
}

function drawTaotieEye(g, cx, cy, r, energy) {
  // Chinese taotie mask eye
  g.strokeStyle = '#fff';
  g.lineWidth = 2.5;
  g.beginPath();
  g.moveTo(cx - r, cy);
  g.quadraticCurveTo(cx, cy - r * 1.2, cx + r, cy);
  g.quadraticCurveTo(cx, cy + r * 1.2, cx - r, cy);
  g.stroke();

  g.fillStyle = '#000';
  g.beginPath(); g.arc(cx, cy, r * 0.55, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#fff';
  g.beginPath(); g.arc(cx, cy, r * 0.3 + energy * r * 0.2, 0, Math.PI * 2); g.fill();

  // spiral horns
  g.strokeStyle = '#fff';
  g.lineWidth = 2;
  for (const dir of [-1, 1]) {
    g.beginPath();
    for (let a = 0; a < Math.PI * 3; a += 0.2) {
      const rr = r * 0.25 * (a / (Math.PI * 3)) * 1.6;
      const px = cx + dir * (r * 0.9 + Math.cos(a) * rr);
      const py = cy - r * 0.6 - Math.sin(a) * rr;
      a === 0 ? g.moveTo(px, py) : g.lineTo(px, py);
    }
    g.stroke();
  }
}

function drawCloudScroll(g, cx, cy, size, rng) {
  // Chinese yunwen — spiraling cloud curl
  g.strokeStyle = '#fff';
  g.lineWidth = 2;
  const arms = 2 + Math.floor(rng() * 2);
  for (let a = 0; a < arms; a++) {
    const dir = a % 2 === 0 ? 1 : -1;
    g.beginPath();
    for (let i = 0; i < 28; i++) {
      const ang = (i / 28) * Math.PI * 2;
      const r = size * (i / 28) * 0.45;
      const px = cx + dir * Math.cos(ang) * r;
      const py = cy + Math.sin(ang) * r;
      i === 0 ? g.moveTo(px, py) : g.lineTo(px, py);
    }
    g.stroke();
  }
}

function drawAlienCrystal(g, cx, cy, size, rng) {
  // Wild alien crystalline polyhedron
  const pts = 5 + Math.floor(rng() * 3);
  const angleOffset = rng() * Math.PI * 2;
  g.strokeStyle = '#fff';
  g.lineWidth = 2;
  g.beginPath();
  for (let i = 0; i < pts; i++) {
    const a = angleOffset + (i / pts) * Math.PI * 2;
    const r = size * (0.6 + rng() * 0.4);
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    i === 0 ? g.moveTo(x, y) : g.lineTo(x, y);
  }
  g.closePath();
  g.stroke();
  // inner refraction lines
  g.lineWidth = 1;
  for (let i = 0; i < pts; i++) {
    const a = angleOffset + (i / pts) * Math.PI * 2;
    const r = size * 0.4;
    g.beginPath();
    g.moveTo(cx, cy);
    g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    g.stroke();
  }
}

function drawAlienTendril(g, cx, cy, length, rng, t) {
  // wild alien tendril / claw
  const arms = 2 + Math.floor(rng() * 3);
  g.strokeStyle = '#fff';
  g.lineWidth = 1.8;
  for (let i = 0; i < arms; i++) {
    const baseA = (i / arms) * Math.PI * 2 + rng() * 0.6;
    g.beginPath();
    let px = cx, py = cy;
    g.moveTo(px, py);
    for (let k = 0; k < 10; k++) {
      const a = baseA + Math.sin(k * 0.6 + t * 3 + i) * 0.35;
      const r = length * (k / 10);
      px = cx + Math.cos(a) * r;
      py = cy + Math.sin(a) * r;
      g.lineTo(px, py);
    }
    g.stroke();
  }
}

function drawSealStamp(g, cx, cy, size, rng) {
  // Chinese seal stamp — square with abstract character strokes
  g.strokeStyle = '#fff';
  g.lineWidth = 3;
  g.strokeRect(cx - size / 2, cy - size / 2, size, size);
  g.lineWidth = 2;
  const strokes = 4 + Math.floor(rng() * 4);
  for (let i = 0; i < strokes; i++) {
    const sx = cx - size * 0.35 + rng() * size * 0.7;
    const sy = cy - size * 0.35 + rng() * size * 0.7;
    const len = size * (0.15 + rng() * 0.3);
    const horiz = rng() > 0.5;
    g.beginPath();
    g.moveTo(sx, sy);
    g.lineTo(horiz ? sx + len : sx, horiz ? sy : sy + len);
    g.stroke();
  }
}

// ── COMPOSITION PLANNER ──────────────────────────────────────

const GLYPH_DRAWERS = [
  { name: 'stepfret', fn: drawStepFret, minSize: 40 },
  { name: 'sunstone', fn: drawSunstone, minSize: 60 },
  { name: 'bagua', fn: drawBagua, minSize: 90 },
  { name: 'taotie', fn: drawTaotieEye, minSize: 40 },
  { name: 'cloud', fn: drawCloudScroll, minSize: 60 },
  { name: 'crystal', fn: drawAlienCrystal, minSize: 40 },
  { name: 'tendril', fn: drawAlienTendril, minSize: 60 },
  { name: 'seal', fn: drawSealStamp, minSize: 40 },
];

function buildPlan(seed, w, h, randomness) {
  const rng = makeRng(seed);
  const cells = [];
  const cols = 3;
  const rows = 4;
  const cw = w / cols;
  const ch = h / rows;

  // At low randomness, still fill all cells but with uniform predictable patterns.
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const drawer = GLYPH_DRAWERS[Math.floor(rng() * GLYPH_DRAWERS.length)];
      const jitterX = (rng() - 0.5) * cw * 0.5 * (0.3 + randomness);
      const jitterY = (rng() - 0.5) * ch * 0.4 * (0.3 + randomness);
      const size = Math.min(cw, ch) * (drawer.minSize / 100) * (0.7 + rng() * 0.6);
      cells.push({
        drawer,
        cx: c * cw + cw / 2 + jitterX,
        cy: r * ch + ch / 2 + jitterY,
        size,
        phase: rng() * Math.PI * 2,
        freqBin: Math.floor(rng() * 256),
      });
    }
  }

  // Extra scattered micro-glyphs at high randomness
  const extraCount = Math.floor(randomness * 28);
  for (let i = 0; i < extraCount; i++) {
    const drawer = GLYPH_DRAWERS[Math.floor(rng() * GLYPH_DRAWERS.length)];
    cells.push({
      drawer,
      cx: rng() * w,
      cy: rng() * h,
      size: 20 + rng() * 40,
      phase: rng() * Math.PI * 2,
      freqBin: Math.floor(rng() * 256),
    });
  }

  return cells;
}

// ── MAIN RENDER ──────────────────────────────────────────────

export default function algeventual({ g, w, h, t, analysis, state }) {
  const react = state.reactivity / 0.75;
  const randomness = Math.max(0, Math.min(1, state.randomness));

  // Rebuild the plan only when seed inputs change
  const seed = makeSeed('algeventual', state, analysis);
  if (seed !== cachedSeed || randomness !== cachedRandomness || state.variationSalt !== cachedSalt) {
    cachedSeed = seed;
    cachedRandomness = randomness;
    cachedSalt = state.variationSalt;
    cachedRng = makeRng(seed);
    cachedPlan = buildPlan(seed, w, h, randomness);
  }

  g.fillStyle = '#000';
  g.fillRect(0, 0, w, h);

  const lane = analysis ? { low: analysis.low, mid: analysis.mid, high: analysis.high, rms: analysis.rms } : { low: 0.15, mid: 0.15, high: 0.15, rms: 0.12 };

  // draw the plan
  for (const cell of cachedPlan) {
    const drawer = cell.drawer;
    const e = analysis ? analysis.bins[cell.freqBin] : 0.2;

    g.save();
    const drift = randomness * 30 * Math.sin(t * 1.2 + cell.phase);
    g.translate(cell.cx + drift, cell.cy);

    drawer.fn(g, 0, 0, cell.size * (0.85 + e * 0.25 * react), cachedRng, e, t);

    g.restore();
  }

  // technical side rails + header
  g.fillStyle = '#fff';
  g.fillRect(0, 0, w, 2);
  g.fillRect(0, h - 2, w, 2);
  for (let y = 0; y < h; y += 12) {
    g.fillStyle = '#555';
    g.fillRect(0, y, 6, 4);
    g.fillRect(w - 6, y, 6, 4);
  }

  // occasional glitch tearing
  if (lane.high > 0.45 || randomness > 0.7) {
    for (let i = 0; i < Math.floor(2 + randomness * 6); i++) {
      const y = Math.random() * h;
      g.fillStyle = 'rgba(255,255,255,0.35)';
      g.fillRect(0, y, w, 2 + Math.random() * 4);
    }
  }
}