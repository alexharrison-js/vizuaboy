// src/visualizers/algeventual.js
// Dense black & white technical schematic / ancient-alien-data-dashboard
// inspired by @algeventual. Pure white intricate linework on pure black.
// Integrates Mayan/Aztec (step-fret, sunstone), Ancient Chinese (bagua,
// taotie eyes, cloud scroll, seal stamps), and wild alien crystalline /
// tendril glyphs. Every data element reacts to audio bins like Dashboard.
// Randomness/Reseed swaps the glyph vocabulary, layout slots, and positions.

import { makeSeed, makeRng, pick } from './seed-utils.js';

let cachedSeed = 0;
let cachedRng = null;
let cachedPlan = null;
let cachedSalt = 0;
let cachedRandomness = -1;

/* ─────────────────────────────────────────────────────────────
   GLYPH VOCABULARY — Mayan / Aztec / Chinese / Alien / Tech
   ───────────────────────────────────────────────────────────── */

function drawStepFret(g, cx, cy, size, energy, rng) {
  // Mayan/Aztec greca stepped fret with energy fill
  const steps = 3 + Math.floor(rng() * 2);
  const stepLen = size / (steps * 2);
  g.strokeStyle = '#ffffff';
  g.lineWidth = 2;
  g.beginPath();
  let x = cx - size / 2;
  let y = cy - size * 0.4;
  g.moveTo(x, y);
  for (let i = 0; i < steps; i++) {
    x += stepLen; g.lineTo(x, y);
    y += stepLen; g.lineTo(x, y);
    x += stepLen; g.lineTo(x, y);
    y -= stepLen; g.lineTo(x, y);
  }
  g.stroke();

  // reactive center bar
  const bw = size * (0.1 + energy * 0.5);
  g.fillStyle = energy > 0.25 ? '#ffffff' : '#555';
  g.fillRect(cx - bw / 2, cy + size * 0.1, bw, size * 0.12);
}

function drawSunstone(g, cx, cy, radius, energy, t) {
  // Aztec sunstone wheel — reacts to energy
  g.strokeStyle = '#ffffff';
  g.lineWidth = 2;
  g.beginPath(); g.arc(cx, cy, radius, 0, Math.PI * 2); g.stroke();
  g.beginPath(); g.arc(cx, cy, radius * 0.68, 0, Math.PI * 2); g.stroke();

  const rays = 16;
  for (let i = 0; i < rays; i++) {
    const a = (i / rays) * Math.PI * 2 + t * 0.15;
    const len = radius * (0.95 + energy * 0.35 * Math.sin(i * 2 + t * 3));
    g.beginPath();
    g.moveTo(cx + Math.cos(a) * radius * 0.7, cy + Math.sin(a) * radius * 0.7);
    g.lineTo(cx + Math.cos(a) * len, cy + Math.sin(a) * len);
    g.stroke();
  }
  // face
  const eyeR = radius * 0.12;
  const sp = radius * 0.24;
  g.fillStyle = '#000';
  g.beginPath(); g.arc(cx - sp, cy - eyeR * 0.6, eyeR, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.arc(cx + sp, cy - eyeR * 0.6, eyeR, 0, Math.PI * 2); g.fill();
  g.fillStyle = energy > 0.3 ? '#fff' : '#666';
  g.beginPath(); g.arc(cx - sp, cy - eyeR * 0.6, eyeR * (0.35 + energy * 0.3), 0, Math.PI * 2); g.fill();
  g.beginPath(); g.arc(cx + sp, cy - eyeR * 0.6, eyeR * (0.35 + energy * 0.3), 0, Math.PI * 2); g.fill();
}

function drawBagua(g, cx, cy, radius, energy, t) {
  // Ancient Chinese bagua trigrams
  const trigrams = ['111', '110', '101', '100', '011', '010', '001', '000'];
  g.save();
  g.translate(cx, cy);
  g.rotate(t * 0.12);
  for (let i = 0; i < 8; i++) {
    g.save();
    g.rotate((i / 8) * Math.PI * 2);
    const tri = trigrams[i];
    for (let j = 0; j < 3; j++) {
      const y = -radius * 0.88 - j * (radius * 0.14);
      g.fillStyle = '#fff';
      g.globalAlpha = 0.5 + energy * 0.5;
      if (tri[j] === '1') {
        g.fillRect(-radius * 0.22, y, radius * 0.44, radius * 0.055);
      } else {
        g.fillRect(-radius * 0.22, y, radius * 0.16, radius * 0.055);
        g.fillRect(radius * 0.06, y, radius * 0.16, radius * 0.055);
      }
    }
    g.restore();
  }
  g.restore();
  g.globalAlpha = 1;
}

function drawTaotieEye(g, cx, cy, r, energy) {
  // Chinese taotie mask eye with spiral horns
  g.strokeStyle = '#fff';
  g.lineWidth = 2.2;
  g.beginPath();
  g.moveTo(cx - r, cy);
  g.quadraticCurveTo(cx, cy - r * 1.15, cx + r, cy);
  g.quadraticCurveTo(cx, cy + r * 1.15, cx - r, cy);
  g.stroke();

  g.fillStyle = '#000';
  g.beginPath(); g.arc(cx, cy, r * 0.52, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#fff';
  g.beginPath(); g.arc(cx, cy, r * (0.2 + energy * 0.25), 0, Math.PI * 2); g.fill();

  for (const dir of [-1, 1]) {
    g.beginPath();
    for (let a = 0; a < Math.PI * 2.5; a += 0.25) {
      const rr = r * 0.22 * (a / (Math.PI * 2.5));
      const px = cx + dir * (r * 0.85 + Math.cos(a) * rr);
      const py = cy - r * 0.55 - Math.sin(a) * rr;
      a === 0 ? g.moveTo(px, py) : g.lineTo(px, py);
    }
    g.stroke();
  }
}

function drawCloudScroll(g, cx, cy, size, energy) {
  g.strokeStyle = '#fff';
  g.lineWidth = 1.8;
  for (let s = 0; s < 2; s++) {
    const dir = s === 0 ? 1 : -1;
    g.beginPath();
    for (let i = 0; i < 24; i++) {
      const ang = (i / 24) * Math.PI * 2;
      const rr = size * (i / 24) * (0.35 + energy * 0.15);
      const px = cx + dir * Math.cos(ang) * rr;
      const py = cy + Math.sin(ang) * rr;
      i === 0 ? g.moveTo(px, py) : g.lineTo(px, py);
    }
    g.stroke();
  }
}

function drawAlienCrystal(g, cx, cy, size, energy, rng) {
  const pts = 5 + Math.floor(rng() * 3);
  const off = rng() * Math.PI * 2;
  g.strokeStyle = '#fff';
  g.lineWidth = 2;
  g.beginPath();
  for (let i = 0; i < pts; i++) {
    const a = off + (i / pts) * Math.PI * 2;
    const rr = size * (0.65 + rng() * 0.35 + energy * 0.12);
    const x = cx + Math.cos(a) * rr;
    const y = cy + Math.sin(a) * rr;
    i === 0 ? g.moveTo(x, y) : g.lineTo(x, y);
  }
  g.closePath();
  g.stroke();
  g.lineWidth = 1;
  for (let i = 0; i < pts; i++) {
    const a = off + (i / pts) * Math.PI * 2;
    g.beginPath();
    g.moveTo(cx, cy);
    g.lineTo(cx + Math.cos(a) * size * 0.42, cy + Math.sin(a) * size * 0.42);
    g.stroke();
  }
}

function drawAlienTendril(g, cx, cy, len, energy, rng, t) {
  const arms = 2 + Math.floor(rng() * 3);
  g.strokeStyle = '#fff';
  g.lineWidth = 1.8;
  for (let i = 0; i < arms; i++) {
    const baseA = (i / arms) * Math.PI * 2 + rng() * 0.5;
    g.beginPath();
    g.moveTo(cx, cy);
    for (let k = 1; k <= 10; k++) {
      const a = baseA + Math.sin(k * 0.6 + t * 2.5 + i) * 0.35;
      const r = len * (k / 10) * (0.85 + energy * 0.25);
      g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    }
    g.stroke();
  }
}

function drawSealStamp(g, cx, cy, size, energy, rng) {
  g.strokeStyle = '#fff';
  g.lineWidth = 3;
  g.strokeRect(cx - size / 2, cy - size / 2, size, size);
  g.lineWidth = 2;
  const strokes = 4 + Math.floor(rng() * 4);
  for (let i = 0; i < strokes; i++) {
    const sx = cx - size * 0.34 + rng() * size * 0.68;
    const sy = cy - size * 0.34 + rng() * size * 0.68;
    const l = size * (0.15 + rng() * 0.28) * (0.85 + energy * 0.3);
    const h = rng() > 0.5;
    g.beginPath();
    g.moveTo(sx, sy);
    g.lineTo(h ? sx + l : sx, h ? sy : sy + l);
    g.stroke();
  }
}

function drawDial(g, cx, cy, radius, segs, energy, t) {
  // Concentric segmented dial (core @algeventual motif)
  g.save();
  g.translate(cx, cy);
  for (let i = 0; i < segs; i++) {
    const a0 = (i / segs) * Math.PI * 2;
    const a1 = ((i + 0.72) / segs) * Math.PI * 2;
    const active = (i / segs) < (0.28 + energy * 0.62);
    g.beginPath();
    g.arc(0, 0, radius, a0, a1);
    g.arc(0, 0, radius * 0.7, a1, a0, true);
    g.closePath();
    g.fillStyle = active ? '#fff' : '#222';
    g.fill();
  }
  for (let i = 0; i < segs * 2; i++) {
    const a = (i / (segs * 2)) * Math.PI * 2 + t * 0.12;
    g.strokeStyle = i % 4 === 0 ? '#fff' : '#666';
    g.lineWidth = 1.2;
    g.beginPath();
    g.moveTo(Math.cos(a) * radius * 1.08, Math.sin(a) * radius * 1.08);
    g.lineTo(Math.cos(a) * radius * (1.16 + (i % 3 === 0 ? 0.08 : 0)), Math.sin(a) * radius * (1.16 + (i % 3 === 0 ? 0.08 : 0)));
    g.stroke();
  }
  g.fillStyle = '#000';
  g.beginPath(); g.arc(0, 0, radius * 0.38, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#fff'; g.lineWidth = 2;
  g.beginPath(); g.arc(0, 0, radius * 0.38, 0, Math.PI * 2); g.stroke();
  g.fillStyle = '#fff';
  g.beginPath(); g.arc(0, 0, radius * (0.14 + energy * 0.22), 0, Math.PI * 2); g.fill();
  g.restore();
}

function drawFanDisc(g, cx, cy, radius, energy, t, analysis) {
  // Bright radial fan disc (distinctive @algeventual bright circle)
  g.fillStyle = '#000';
  g.beginPath(); g.arc(cx, cy, radius, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#fff'; g.lineWidth = 2.5;
  g.beginPath(); g.arc(cx, cy, radius, 0, Math.PI * 2); g.stroke();

  const rays = 56;
  for (let i = 0; i < rays; i++) {
    const a = (i / rays) * Math.PI * 2 + t * 0.4;
    const e = analysis ? analysis.bins[Math.floor((i / rays) * 180)] : energy;
    const len = radius * (0.22 + e * 0.72);
    g.strokeStyle = e > 0.28 ? '#fff' : '#555';
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(cx, cy);
    g.lineTo(cx + Math.cos(a) * len, cy + Math.sin(a) * len);
    g.stroke();
  }
}

function drawSpine(g, cx, y0, y1, width, energy) {
  const segs = 16;
  for (let i = 0; i < segs; i++) {
    const p = i / segs;
    const y = y0 + p * (y1 - y0);
    const ww = width * (0.35 + 0.65 * Math.sin(p * Math.PI));
    const off = Math.sin(p * 20) * energy * 8;
    g.strokeStyle = '#fff';
    g.lineWidth = 2;
    g.strokeRect(cx - ww / 2 + off, y, ww, (y1 - y0) / segs - 3);
  }
}

function drawTickRuler(g, x0, x1, y, majorCount, energy) {
  const total = x1 - x0;
  const step = total / (majorCount * 4);
  const ticks = majorCount * 4;
  for (let i = 0; i <= ticks; i++) {
    const x = x0 + i * step;
    const major = i % 4 === 0;
    const hgt = major ? 14 + energy * 16 : 6 + energy * 8;
    g.strokeStyle = '#fff';
    g.lineWidth = major ? 2 : 1;
    g.beginPath();
    g.moveTo(x, y - hgt);
    g.lineTo(x, y);
    g.stroke();
  }
  g.beginPath(); g.moveTo(x0, y); g.lineTo(x1, y); g.lineWidth = 1; g.stroke();
}

function drawGlyphColumn(g, cx, y0, y1, width, blocks, energy) {
  const totalH = y1 - y0;
  const gap = 4;
  const bh = (totalH - gap * (blocks - 1)) / blocks;
  for (let i = 0; i < blocks; i++) {
    const y = y0 + i * (bh + gap);
    const active = (i / blocks) < (0.32 + energy * 0.6);
    const kind = i % 4;
    if (kind === 0) {
      g.fillStyle = active ? '#fff' : '#1a1a1a';
      g.fillRect(cx - width / 2, y, width, bh);
    } else if (kind === 1) {
      g.fillStyle = active ? '#fff' : '#1a1a1a';
      g.fillRect(cx - width / 2, y, width * 0.42, bh);
      g.fillRect(cx + width * 0.08, y, width * 0.42, bh);
    } else if (kind === 2) {
      g.strokeStyle = active ? '#fff' : '#333';
      g.lineWidth = 2;
      g.strokeRect(cx - width / 2 + 1, y + 1, width - 2, bh - 2);
      if (active) {
        g.fillStyle = '#fff';
        g.fillRect(cx - width * 0.15, y + bh * 0.3, width * 0.3, bh * 0.4);
      }
    } else {
      const n = 5, tw = width / n;
      g.fillStyle = active ? '#fff' : '#222';
      for (let k = 0; k < n; k++) g.fillRect(cx - width / 2 + k * tw, y, tw * 0.55, bh * 0.9);
    }
  }
}

/* ─────────────────────────────────────────────────────────────
   PLAN BUILDER — dense vertical schematic panels
   ───────────────────────────────────────────────────────────── */

const GLYPH_SET = [
  { fn: drawStepFret, min: 42 },
  { fn: drawSunstone, min: 55 },
  { fn: drawBagua, min: 78 },
  { fn: drawTaotieEye, min: 38 },
  { fn: drawCloudScroll, min: 54 },
  { fn: drawAlienCrystal, min: 40 },
  { fn: drawAlienTendril, min: 54 },
  { fn: drawSealStamp, min: 40 },
];

function buildPlan(seed, w, h, randomness) {
  const rng = makeRng(seed);

  // Dense 6-column vertical strip layout like @algeventual reference
  const panels = [];
  const cols = 3;
  const rows = 4;
  const cw = w / cols;
  const ch = h / rows;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const drawer = GLYPH_SET[Math.floor(rng() * GLYPH_SET.length)];
      const jitterX = (rng() - 0.5) * cw * 0.35 * randomness;
      const jitterY = (rng() - 0.5) * ch * 0.3 * randomness;
      panels.push({
        drawer,
        cx: c * cw + cw / 2 + jitterX,
        cy: r * ch + ch / 2 + jitterY,
        size: Math.min(cw, ch) * (drawer.min / 100) * (0.75 + rng() * 0.5),
        freqBin: Math.floor(rng() * 256),
        phase: rng() * 6.28,
      });
    }
  }

  // extra micro-glyphs at high randomness
  const extra = Math.floor(randomness * 32);
  for (let i = 0; i < extra; i++) {
    const drawer = GLYPH_SET[Math.floor(rng() * GLYPH_SET.length)];
    panels.push({
      drawer,
      cx: rng() * w,
      cy: rng() * h,
      size: 20 + rng() * 36,
      freqBin: Math.floor(rng() * 256),
      phase: rng() * 6.28,
    });
  }

  return { panels, rng };
}

/* ─────────────────────────────────────────────────────────────
   MAIN RENDER
   ───────────────────────────────────────────────────────────── */

export default function algeventual({ g, w, h, t, analysis, state }) {
  const react = state.reactivity / 0.75;
  const randomness = Math.max(0, Math.min(1, state.randomness));
  const seed = makeSeed('algeventual', state, analysis);

  if (seed !== cachedSeed || randomness !== cachedRandomness || state.variationSalt !== cachedSalt) {
    cachedSeed = seed;
    cachedRandomness = randomness;
    cachedSalt = state.variationSalt;
    cachedRng = makeRng(seed);
    cachedPlan = buildPlan(seed, w, h, randomness);
  }

  const low = analysis ? analysis.low : 0.15;
  const mid = analysis ? analysis.mid : 0.15;
  const high = analysis ? analysis.high : 0.15;
  const rms = analysis ? analysis.rms : 0.12;

  g.fillStyle = '#000000';
  g.fillRect(0, 0, w, h);

  // 1. dense grid panels (each panel = one glyph, reacts to its own frequency bin)
  for (const p of cachedPlan.panels) {
    const e = analysis ? analysis.bins[p.freqBin] : 0.2;
    const drift = randomness * 20 * Math.sin(t * 1.1 + p.phase);
    g.save();
    g.translate(p.cx + drift, p.cy);
    p.drawer.fn(g, 0, 0, p.size * (0.85 + e * 0.3 * react), e, t, cachedRng);
    g.restore();
  }

  // 2. Dense schematic skeleton overlay (dials, fan disc, spines, tick rulers, glyph columns)
  drawDial(g, w * 0.16, h * 0.10, w * 0.05, 28, 0.35 + low * 0.6, t);
  drawTickRuler(g, w * 0.28, w * 0.66, h * 0.09, 12, mid);
  drawTickRuler(g, w * 0.28, w * 0.66, h * 0.14, 12, high);

  drawFanDisc(g, w * 0.36, h * 0.28, w * 0.08, low, t, analysis);

  drawSpine(g, w * 0.13, h * 0.40, h * 0.62, w * 0.04, mid);
  drawSpine(g, w * 0.87, h * 0.44, h * 0.66, w * 0.04, high);

  for (let i = 0; i < 5; i++) {
    const cx = w * (0.24 + i * 0.065);
    const e = analysis ? analysis.bins[(i * 40 + 20) % 256] : 0.25;
    drawGlyphColumn(g, cx, h * 0.40, h * 0.62, w * 0.04, 12, 0.35 + e * 0.6);
  }

  drawTickRuler(g, w * 0.18, w * 0.82, h * 0.66, 20, mid);
  drawTickRuler(g, w * 0.18, w * 0.82, h * 0.71, 20, low);

  drawGlyphColumn(g, w * 0.14, h * 0.74, h * 0.94, w * 0.06, 10, 0.35 + high * 0.6);
  drawGlyphColumn(g, w * 0.30, h * 0.74, h * 0.94, w * 0.09, 8, 0.35 + low * 0.6);

  // side rails
  g.fillStyle = '#555';
  for (let y = 0; y < h; y += 12) {
    g.fillRect(0, y, 6, 4);
    g.fillRect(w - 6, y, 6, 4);
  }

  // top/bottom rules
  g.fillStyle = '#fff';
  g.fillRect(0, 0, w, 2);
  g.fillRect(0, h - 2, w, 2);

  // transient glitch tearing
  if (high > 0.45 || randomness > 0.7) {
    for (let i = 0; i < Math.floor(2 + randomness * 6); i++) {
      const y = Math.random() * h;
      g.fillStyle = 'rgba(255,255,255,0.35)';
      g.fillRect(0, y, w, 2 + Math.random() * 4);
    }
  }
}