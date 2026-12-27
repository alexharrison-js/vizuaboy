// src/visualizers/neon-streams.js
// Inspired by @gdunnart (IG) light-stream / dendrite-brain visuals.
// Long luminous green/white curves sweeping across pure black, with
// dendritic branching clusters in upper dark space. Gentle motion;
// reacts to audio via brightness, spark twinkle, and branch pulse.

import { makeSeed, makeRng } from './seed-utils.js';

let cachedSeed = 0, cachedRandomness = -1, cachedSalt = 0;
let cachedPlan = null;

function buildPlan(rng, w, h, randomness) {
  // ~80 long curved stream curves fanning from bottom-left to top-right
  const streams = [];
  const count = 70 + Math.floor(rng() * 40);
  for (let i = 0; i < count; i++) {
    streams.push({
      x0: w * (-0.15 + rng() * 0.9),
      y0: h * (0.15 + rng() * 0.95),
      x1: w * (0.55 + rng() * 0.6),
      y1: h * (-0.1 + rng() * 0.8),
      cx: w * (0.1 + rng() * 0.6),
      cy: h * (0.05 + rng() * 0.8),
      hue: 110 + rng() * 40, // green range
      sat: 60 + rng() * 40,
      light: 55 + rng() * 35,
      width: 0.7 + rng() * 1.6,
      sparkPhase: rng() * 6.28,
      freqBin: Math.floor(rng() * 256),
      phase: rng() * 6.28,
    });
  }

  // ~10 dendritic branch clusters (neuron / lightning trees)
  const branches = [];
  const branchCount = 6 + Math.floor(randomness * 10);
  for (let i = 0; i < branchCount; i++) {
    branches.push({
      cx: w * (0.1 + rng() * 0.85),
      cy: h * (0.05 + rng() * 0.5),
      size: 40 + rng() * 90,
      angle: rng() * Math.PI * 2,
      hue: 110 + rng() * 50,
      phase: rng() * 6.28,
      freqBin: Math.floor(rng() * 256),
      // recursive branch structure pre-computed
      tree: buildTree(rng, 3, 4),
    });
  }

  return { streams, branches };
}

function buildTree(rng, depth, maxBranches) {
  if (depth <= 0) return [];
  const n = 2 + Math.floor(rng() * (maxBranches - 1));
  const out = [];
  for (let i = 0; i < n; i++) {
    out.push({
      angle: (i / n) * Math.PI * 0.8 - Math.PI * 0.4 + (rng() - 0.5) * 0.4,
      len: 0.4 + rng() * 0.6,
      children: buildTree(rng, depth - 1, maxBranches),
    });
  }
  return out;
}

function drawBranch(g, x, y, angle, len, tree, depth) {
  const x2 = x + Math.cos(angle) * len;
  const y2 = y + Math.sin(angle) * len;
  g.lineWidth = Math.max(0.6, 2.2 - depth * 0.5);
  g.beginPath();
  g.moveTo(x, y);
  g.lineTo(x2, y2);
  g.stroke();

  for (const child of tree) {
    drawBranch(g, x2, y2, angle + child.angle, len * child.len, child.children, depth + 1);
  }
}

export default function neonStreams({ g, w, h, t, analysis, state }) {
  const react = state.reactivity / 0.75;
  const motion = state.motion;
  const randomness = Math.max(0, Math.min(1, state.randomness));
  const seed = makeSeed('neon-streams', state, analysis);

  if (seed !== cachedSeed || randomness !== cachedRandomness || state.variationSalt !== cachedSalt) {
    cachedSeed = seed;
    cachedRandomness = randomness;
    cachedSalt = state.variationSalt;
    cachedPlan = buildPlan(makeRng(seed), w, h, randomness);
  }

  const rms = analysis ? analysis.rms : 0.12;
  const low = analysis ? analysis.low : 0.2;
  const high = analysis ? analysis.high : 0.2;

  const custom = state.paletteName === null || state.paletteName !== 'ember';
  const cBg = custom && state.bg !== '#101116' ? state.bg : '#000000';

  g.fillStyle = cBg;
  g.fillRect(0, 0, w, h);

  // 1. Long luminous stream curves
  g.save();
  g.globalCompositeOperation = 'lighter';
  g.shadowColor = '#8dff9a';
  g.shadowBlur = 12;

  for (const s of cachedPlan.streams) {
    const e = analysis ? analysis.bins[s.freqBin] : 0.2;
    const sway = Math.sin(t * 0.6 * motion + s.phase) * 30 * motion;

    // curve control points with slight audio-driven bend
    const cx = s.cx + sway;
    const cy = s.cy + Math.cos(t * 0.5 * motion + s.phase) * 20 * motion;

    g.strokeStyle = custom
      ? state.secondary
      : `hsla(${s.hue}, ${s.sat}%, ${s.light}%, ${0.4 + e * 0.6})`;
    g.lineWidth = s.width * (0.8 + e * 0.8 * react);

    g.beginPath();
    g.moveTo(s.x0, s.y0);
    g.quadraticCurveTo(cx, cy, s.x1, s.y1);
    g.stroke();

    // bright sparkle node along the line
    const sparkT = 0.3 + 0.5 * (0.5 + 0.5 * Math.sin(t * 2 + s.sparkPhase + e * 4));
    const sx = s.x0 + (cx - s.x0) * 2 * sparkT * (1 - sparkT) + (s.x1 - s.x0) * sparkT * sparkT;
    const sy = s.y0 + (cy - s.y0) * 2 * sparkT * (1 - sparkT) + (s.y1 - s.y0) * sparkT * sparkT;
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.arc(sx, sy, 1.5 + e * 4 * react, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();

  // 2. Dendritic branch clusters
  g.save();
  g.shadowColor = '#8dff9a';
  g.shadowBlur = 10;
  for (const b of cachedPlan.branches) {
    const e = analysis ? analysis.bins[b.freqBin] : 0.2;
    g.strokeStyle = custom
      ? state.secondary
      : `hsl(${b.hue}, 75%, ${55 + e * 20}%)`;
    g.globalAlpha = 0.55 + e * 0.45;
    const size = b.size * (0.8 + e * 0.4 * react);
    for (const arm of b.tree) {
      drawBranch(g, b.cx, b.cy, b.angle + arm.angle, size * arm.len, arm.children, 0);
    }
  }
  g.globalAlpha = 1;
  g.restore();

  // 3. Soft vignette to emphasize the stream sweep
  const grad = g.createRadialGradient(w * 0.5, h * 0.5, w * 0.3, w * 0.5, h * 0.5, w * 0.75);
  grad.addColorStop(0, 'rgba(0,0,0,0)');
  grad.addColorStop(1, 'rgba(0,0,0,0.5)');
  g.fillStyle = grad;
  g.fillRect(0, 0, w, h);

  // 4. Subtle audio-driven brightness lift
  if (high > 0.45 || rms > 0.28) {
    g.fillStyle = custom ? state.secondary : '#7dffa0';
    g.globalAlpha = Math.min(0.1, rms * 0.2);
    g.fillRect(0, 0, w, h);
    g.globalAlpha = 1;
  }
}