// src/visualizers/psychofuturist.js
// Psychedelic cyber-organic mandala collage with randomness-driven
// Mayan/Aztec sunstones, Chinese taotie eyes, alien tendril sigils,
// and circuit-pillar columns.

import { makeSeed, makeRng, pick } from './seed-utils.js';

let cachedSeed = 0, cachedRandomness = -1, cachedSalt = 0;
let cachedPlan = null;

const PATCH_COLORS = [
  '#ff1e2d', '#0aa8ff', '#00ff77', '#ff8a00',
  '#d400ff', '#ffea00', '#00f0ff', '#ff0080',
  '#6b00ff', '#3aff00', '#ffffff', '#1a1a3a',
];

// ── GLYPH DRAWERS ───────────────────────────────────────────

function drawAztecSun(g, cx, cy, r, t, energy) {
  g.save();
  g.translate(cx, cy);
  g.strokeStyle = '#d8b868'; g.lineWidth = 3;
  g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.stroke();
  // rays
  const rays = 16;
  for (let i = 0; i < rays; i++) {
    const a = (i / rays) * Math.PI * 2 + t * 0.2;
    g.beginPath();
    g.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    g.lineTo(Math.cos(a) * (r + 16 + energy * 14), Math.sin(a) * (r + 16 + energy * 14));
    g.stroke();
  }
  // face features
  g.fillStyle = '#120e0c';
  g.beginPath(); g.arc(0, 0, r * 0.6, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#ffe9a0';
  g.beginPath(); g.arc(-r * 0.25, -r * 0.15, r * 0.12, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.arc(r * 0.25, -r * 0.15, r * 0.12, 0, Math.PI * 2); g.fill();
  // mouth
  g.strokeStyle = '#ffe9a0'; g.lineWidth = 2;
  g.beginPath();
  g.moveTo(-r * 0.25, r * 0.2);
  g.lineTo(r * 0.25, r * 0.2);
  g.stroke();
  g.restore();
}

function drawTaotieMask(g, cx, cy, r, energy) {
  g.strokeStyle = '#c8a858'; g.lineWidth = 3;
  // eyes
  for (const dir of [-1, 1]) {
    g.beginPath();
    g.ellipse(cx + dir * r * 0.35, cy - r * 0.1, r * 0.25, r * 0.15, 0, 0, Math.PI * 2);
    g.stroke();
    g.fillStyle = '#ff5a00';
    g.beginPath(); g.arc(cx + dir * r * 0.35, cy - r * 0.1, r * (0.09 + energy * 0.05), 0, Math.PI * 2); g.fill();
  }
  // horn spirals
  g.strokeStyle = '#c8a858';
  for (const dir of [-1, 1]) {
    g.beginPath();
    for (let a = 0; a < Math.PI * 3; a += 0.25) {
      const rr = r * 0.18 * (a / (Math.PI * 3));
      g.lineTo(cx + dir * (r * 0.55 + Math.cos(a) * rr), cy - r * 0.6 - Math.sin(a) * rr);
    }
    g.stroke();
  }
  // mouth
  g.beginPath();
  g.moveTo(cx - r * 0.35, cy + r * 0.35);
  g.lineTo(cx + r * 0.35, cy + r * 0.35);
  g.stroke();
  for (let i = 0; i < 5; i++) {
    const x = cx - r * 0.3 + i * r * 0.15;
    g.beginPath(); g.moveTo(x, cy + r * 0.35); g.lineTo(x, cy + r * 0.5); g.stroke();
  }
}

function drawAlienSigil(g, cx, cy, r, rng, t) {
  // Crystal/star hybrid
  g.save();
  g.translate(cx, cy);
  g.rotate(t * 0.4);
  const pts = 5 + Math.floor(rng() * 4);
  g.strokeStyle = '#00f0ff'; g.lineWidth = 2;
  g.beginPath();
  for (let i = 0; i < pts; i++) {
    const a = (i / pts) * Math.PI * 2;
    const rr = r * (0.55 + rng() * 0.45);
    const x = Math.cos(a) * rr, y = Math.sin(a) * rr;
    i === 0 ? g.moveTo(x, y) : g.lineTo(x, y);
  }
  g.closePath(); g.stroke();
  // inner star
  g.fillStyle = '#6bff00';
  g.beginPath();
  for (let i = 0; i < pts; i++) {
    const a = (i / pts) * Math.PI * 2 + Math.PI / pts;
    const x = Math.cos(a) * r * 0.25, y = Math.sin(a) * r * 0.25;
    i === 0 ? g.moveTo(x, y) : g.lineTo(x, y);
  }
  g.closePath(); g.fill();
  g.restore();
}

function drawTendrilCluster(g, cx, cy, len, rng, t) {
  const arms = 3 + Math.floor(rng() * 4);
  for (let i = 0; i < arms; i++) {
    const baseA = (i / arms) * Math.PI * 2 + rng() * 0.5;
    g.strokeStyle = i % 2 ? '#7fff2a' : '#ff1e2d';
    g.lineWidth = 2;
    g.beginPath();
    let x = cx, y = cy;
    g.moveTo(x, y);
    for (let k = 0; k < 12; k++) {
      const a = baseA + Math.sin(k * 0.5 + t * 3 + i) * 0.4;
      x = cx + Math.cos(a) * len * (k / 12);
      y = cy + Math.sin(a) * len * (k / 12);
      g.lineTo(x, y);
    }
    g.stroke();
  }
}

function drawCircuitPillar(g, cx, y0, y1, width, t, analysis, react) {
  const cells = 8;
  const cellH = (y1 - y0) / cells;
  for (let i = 0; i < cells; i++) {
    const y = y0 + i * cellH;
    const e = analysis ? analysis.bins[(i * 14) % 256] : 0.25;
    const c1 = PATCH_COLORS[(i * 2) % PATCH_COLORS.length];
    const c2 = PATCH_COLORS[(i * 2 + 3) % PATCH_COLORS.length];
    const pad = width * 0.1;
    g.fillStyle = c1; g.fillRect(cx - width / 2 + pad, y + pad, width - pad * 2, cellH - pad * 2);
    g.fillStyle = c2; g.fillRect(cx - width * 0.3, y + cellH * 0.22, width * 0.6, cellH * 0.56);
    g.fillStyle = '#0a0a18';
    g.fillRect(cx - width * 0.08, y + cellH * 0.2, width * 0.16, cellH * 0.6);
    if (e > 0.35) {
      g.strokeStyle = '#fff'; g.lineWidth = 2;
      g.strokeRect(cx - width / 2 + pad, y + pad, width - pad * 2, cellH - pad * 2);
    }
  }
}

// ── PLAN BUILDER ────────────────────────────────────────────

function buildPlan(rng, w, h, randomness) {
  const hubX = w * (0.35 + rng() * 0.3);
  const hubY = h * (0.18 + rng() * 0.18);
  const hubR = w * (0.16 + rng() * 0.06);

  const pillars = [];
  const pillarCount = 2 + Math.floor(rng() * 3);
  for (let i = 0; i < pillarCount; i++) {
    pillars.push({
      x: w * (0.1 + rng() * 0.8),
      y0: h * (0.15 + rng() * 0.3),
      y1: h * (0.6 + rng() * 0.3),
      width: w * (0.06 + rng() * 0.05),
    });
  }

  const sigils = [];
  const sigilCount = 6 + Math.floor(randomness * 14);
  for (let i = 0; i < sigilCount; i++) {
    sigils.push({
      type: pick(rng, ['sun', 'taotie', 'alien', 'tendril']),
      x: rng() * w,
      y: rng() * h,
      r: 30 + rng() * 60,
      phase: rng() * 6.28,
    });
  }

  return { hubX, hubY, hubR, pillars, sigils };
}

// ── MAIN RENDER ─────────────────────────────────────────────

export default function psychofuturist({ g, w, h, t, analysis, state }) {
  const react = state.reactivity / 0.75;
  const randomness = Math.max(0, Math.min(1, state.randomness));
  const seed = makeSeed('psychofuturist', state, analysis);

  if (seed !== cachedSeed || randomness !== cachedRandomness || state.variationSalt !== cachedSalt) {
    cachedSeed = seed;
    cachedRandomness = randomness;
    cachedSalt = state.variationSalt;
    cachedPlan = buildPlan(makeRng(seed), w, h, randomness);
  }

  const rms = analysis ? analysis.rms : 0.15;
  const high = analysis ? analysis.high : 0.2;

  g.fillStyle = '#060712';
  g.fillRect(0, 0, w, h);

  // dust stars
  for (let i = 0; i < 80; i++) {
    const px = ((i * 137.5) % w);
    const py = ((i * 297.3 + t * 8) % h);
    g.fillStyle = `rgba(255,255,255,${(0.15 + 0.35 * Math.abs(Math.sin(i * 2.1 + t * 2))) * (0.4 + rms)})`;
    g.fillRect(px, py, 2, 2);
  }

  // tendrils (dark)
  g.strokeStyle = '#0e0c10';
  for (let i = 0; i < 12; i++) {
    g.lineWidth = 8 + i * 2;
    g.beginPath();
    const x0 = (i / 12) * w;
    g.moveTo(x0, 0);
    for (let y = 0; y <= h; y += 40) {
      const sway = Math.sin(y * 0.01 + i * 1.7 + t * 0.8) * 90 + Math.cos(y * 0.02 + i) * 40;
      g.lineTo(x0 + sway, y);
    }
    g.stroke();
  }

  // circuit pillars
  for (const p of cachedPlan.pillars) {
    drawCircuitPillar(g, p.x, p.y0, p.y1, p.width, t, analysis, react);
  }

  // main hub — sunstone / taotie / alien / mandala depending on randomness
  const hubX = cachedPlan.hubX, hubY = cachedPlan.hubY, hubR = cachedPlan.hubR;
  // spikes
  const spikes = 48;
  for (let i = 0; i < spikes; i++) {
    const a = (i / spikes) * Math.PI * 2 + t * 0.15;
    const e = analysis ? analysis.bins[Math.floor((i / spikes) * 200)] : 0.2;
    const len = hubR * (1.15 + 0.35 * Math.sin(i * 4.5 + t * 3) + e * 0.55 * react);
    g.strokeStyle = i % 3 === 0 ? '#fff' : (i % 3 === 1 ? '#c8b070' : '#604828');
    g.lineWidth = 2 + e * 2;
    g.beginPath();
    g.moveTo(hubX + Math.cos(a) * hubR * 0.95, hubY + Math.sin(a) * hubR * 0.95);
    g.lineTo(hubX + Math.cos(a) * len, hubY + Math.sin(a) * len);
    g.stroke();
  }

  // inner disc
  g.save();
  g.beginPath(); g.arc(hubX, hubY, hubR * 0.9, 0, Math.PI * 2); g.clip();
  g.fillStyle = '#0a0a20';
  g.fillRect(hubX - hubR, hubY - hubR, hubR * 2, hubR * 2);
  for (let i = 0; i < 28; i++) {
    const bx = hubX - hubR + (i / 28) * hubR * 2;
    const e = analysis ? analysis.bins[(i * 7) % 256] : 0.25;
    const bw = (hubR * 2 / 28) * (0.7 + 0.5 * Math.sin(i * 1.3 + t * 2));
    g.fillStyle = PATCH_COLORS[(i + Math.floor(t * 0.8)) % PATCH_COLORS.length];
    g.globalAlpha = 0.55 + e * 0.45;
    g.fillRect(bx, hubY - hubR * (0.4 + e * 0.6), bw, hubR * 1.6);
  }
  g.globalAlpha = 1;
  // sub patches
  for (let i = 0; i < 16; i++) {
    const e = analysis ? analysis.bins[(i * 16 + 40) % 256] : 0.2;
    const px = hubX + Math.cos(i * 2.3 + t) * hubR * 0.5 * (0.4 + e);
    const py = hubY + Math.sin(i * 1.7 + t * 0.7) * hubR * 0.45 * (0.4 + e);
    const sz = hubR * 0.18 * (0.6 + 0.4 * Math.sin(i + t * 3));
    g.fillStyle = PATCH_COLORS[(i * 3 + 1) % PATCH_COLORS.length];
    g.fillRect(px - sz / 2, py - sz / 2, sz, sz * 0.8);
  }
  g.restore();

  // mandala hub core
  g.fillStyle = '#120e0c';
  g.beginPath(); g.arc(hubX, hubY, hubR * 0.42, 0, Math.PI * 2); g.fill();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + t * 0.5;
    g.save(); g.translate(hubX, hubY); g.rotate(a);
    g.fillStyle = '#d8b868';
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(hubR * 0.34, -hubR * 0.1);
    g.lineTo(hubR * 0.42, 0);
    g.lineTo(hubR * 0.34, hubR * 0.1);
    g.closePath(); g.fill();
    g.restore();
  }
  g.fillStyle = high > 0.4 ? '#fff' : '#ffe9a0';
  g.beginPath(); g.arc(hubX, hubY, hubR * (0.1 + rms * 0.2 * react), 0, Math.PI * 2); g.fill();

  // sigils
  for (const sig of cachedPlan.sigils) {
    const e = analysis ? analysis.bins[Math.floor((sig.x / w) * 255)] : 0.2;
    const drift = randomness * 15 * Math.sin(t * 1.5 + sig.phase);
    if (sig.type === 'sun') drawAztecSun(g, sig.x + drift, sig.y, sig.r, t, e);
    else if (sig.type === 'taotie') drawTaotieMask(g, sig.x + drift, sig.y, sig.r, e);
    else if (sig.type === 'alien') drawAlienSigil(g, sig.x + drift, sig.y, sig.r, makeRng(seed + sig.x), t);
    else drawTendrilCluster(g, sig.x + drift, sig.y, sig.r * 1.5, makeRng(seed + sig.y), t);
  }

  // scanlines + flash
  g.fillStyle = 'rgba(0,0,0,0.14)';
  for (let y = 0; y < h; y += 3) g.fillRect(0, y, w, 1);

  if (high > 0.45 || rms > 0.3) {
    g.fillStyle = `rgba(255,255,255,${Math.min(0.18, rms * 0.35)})`;
    g.fillRect(0, 0, w, h);
  }
}