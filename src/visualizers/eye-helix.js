// src/visualizers/eye-helix.js
// Inspired by @psychofuturist_ (IG) "Industrial Blindness" piece.
// Tall coral/blue striped helical spine in the center; cloud of small
// eyeballs that blink on audio; large radial starburst eyeball on right;
// blue grid background; left vertical audio-bar glyphs; glitch blocks.
// Randomness re-rolls eyeball positions, helix segments, iris rotation,
// glitch blocks.

import { makeSeed, makeRng, pick } from './seed-utils.js';

let cachedSeed = 0, cachedRandomness = -1, cachedSalt = 0;
let cachedPlan = null;

function buildPlan(rng, w, h, randomness) {
  // Helix segments
  const helixSegs = 26 + Math.floor(rng() * 12);
  // Small eyeballs scattered
  const smallEyes = [];
  const eyeCount = 40 + Math.floor(randomness * 60);
  for (let i = 0; i < eyeCount; i++) {
    smallEyes.push({
      x: rng() * w,
      y: rng() * h,
      r: 6 + rng() * 12,
      hue: rng() < 0.7 ? 210 + rng() * 25 : 20 + rng() * 40,
      phase: rng() * 6.28,
      freqBin: Math.floor(rng() * 256),
      blinkSpeed: 1.5 + rng() * 2.5,
    });
  }
  // Glitch blocks bottom
  const glitchBlocks = [];
  for (let i = 0; i < 14; i++) {
    glitchBlocks.push({
      x: rng() * w,
      y: h * 0.75 + rng() * h * 0.22,
      w: 30 + rng() * 120,
      h: 8 + rng() * 40,
      hue: pick(rng, [0, 220, 350, 200, 300]),
    });
  }
  // Left orb cluster
  const orbs = [];
  for (let i = 0; i < 12; i++) {
    orbs.push({
      x: w * 0.05 + rng() * w * 0.10,
      y: h * 0.25 + rng() * h * 0.45,
      r: 5 + rng() * 9,
      hue: rng() < 0.5 ? 200 + rng() * 30 : 120 + rng() * 30,
      phase: rng() * 6.28,
    });
  }
  return {
    helixSegs, smallEyes, glitchBlocks, orbs,
    irisSpeed: (rng() > 0.5 ? 1 : -1) * (0.15 + rng() * 0.25),
  };
}

function drawEye(g, cx, cy, r, hue, blink, energy, custom) {
  // Blink: 0 = open, 1 = closed
  const openH = r * (1 - blink * 0.9);
  const openW = r;

  // Sclera
  g.fillStyle = '#f0f4f8';
  g.beginPath();
  g.ellipse(cx, cy, openW, openH, 0, 0, Math.PI * 2);
  g.fill();

  if (openH > r * 0.15) {
    // Iris
    const irisR = Math.min(openW, openH) * 0.65;
    g.fillStyle = custom ? hue : `hsl(${hue}, 75%, 45%)`;
    g.beginPath();
    g.arc(cx, cy, irisR, 0, Math.PI * 2);
    g.fill();

    // Pupil
    g.fillStyle = '#0a0a0a';
    g.beginPath();
    g.arc(cx, cy, irisR * (0.4 + energy * 0.35), 0, Math.PI * 2);
    g.fill();

    // Highlight
    g.fillStyle = 'rgba(255,255,255,0.85)';
    g.beginPath();
    g.arc(cx - irisR * 0.3, cy - irisR * 0.3, irisR * 0.2, 0, Math.PI * 2);
    g.fill();
  }

  // Eyelid line
  g.strokeStyle = '#1a1a1a';
  g.lineWidth = 2;
  g.beginPath();
  g.ellipse(cx, cy, openW, openH, 0, 0, Math.PI * 2);
  g.stroke();
}

export default function eyeHelix({ g, w, h, t, analysis, state }) {
  const react = state.reactivity / 0.75;
  const motion = state.motion;
  const randomness = Math.max(0, Math.min(1, state.randomness));
  const seed = makeSeed('eye-helix', state, analysis);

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
  const cBg = custom && state.bg !== '#101116' ? state.bg : '#050a16';
  const cCoral = custom ? state.primary : '#ff5a4a';
  const cBlue = custom ? state.secondary : '#1a5aff';

  g.fillStyle = cBg;
  g.fillRect(0, 0, w, h);

  // 1. Blue grid background
  g.strokeStyle = custom ? state.grid : 'rgba(40, 70, 180, 0.35)';
  g.lineWidth = 1;
  const gxStep = w / 24, gyStep = h / 16;
  for (let x = 0; x < w; x += gxStep) {
    g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke();
  }
  for (let y = 0; y < h; y += gyStep) {
    g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke();
  }

  // 2. Left vertical audio-bar glyphs (white wavy lines like scan-notes)
  g.strokeStyle = '#ffffff';
  for (let col = 0; col < 3; col++) {
    const bx = w * (0.06 + col * 0.055);
    g.lineWidth = 1.6;
    for (let row = 0; row < 8; row++) {
      const by = h * (0.05 + row * 0.08);
      const e = analysis ? analysis.bins[(col * 40 + row * 10) % 256] : 0.2;
      g.beginPath();
      for (let k = 0; k < 12; k++) {
        const x = bx + k * 3;
        const y = by + Math.sin(k * 1.3 + t * 2 + row) * (3 + e * 8 * react);
        k === 0 ? g.moveTo(x, y) : g.lineTo(x, y);
      }
      g.stroke();
    }
  }

  // 3. Left orbs cluster
  for (const o of cachedPlan.orbs) {
    g.fillStyle = custom ? state.secondary : `hsl(${o.hue}, 65%, 55%)`;
    g.beginPath(); g.arc(o.x, o.y, o.r, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#0a0a16';
    g.beginPath(); g.arc(o.x, o.y, o.r * 0.5, 0, Math.PI * 2); g.fill();
  }

  // 4. Central helical spine — coral/blue striped
  const spineX = w * 0.5;
  const spineTop = h * 0.08, spineBot = h * 0.82;
  const segH = (spineBot - spineTop) / cachedPlan.helixSegs;
  const spineHalfW = w * 0.09;

  for (let i = 0; i < cachedPlan.helixSegs; i++) {
    const p = i / cachedPlan.helixSegs;
    const y = spineTop + i * segH;
    const e = analysis ? analysis.bins[Math.floor(p * 255)] : 0.2;
    const wobble = Math.sin(p * 10 + t * 0.8 * motion) * 18 * motion;
    const cx = spineX + wobble;

    // alternating coral / blue bars (like reference helical stripes)
    const stripe = i % 2 === 0;
    g.fillStyle = stripe ? cCoral : cBlue;
    g.globalAlpha = 0.85 + e * 0.15;

    // tapered horizontal bars forming the spine
    const ww = spineHalfW * (0.7 + 0.4 * Math.sin(p * Math.PI) + e * 0.3 * react);
    g.fillRect(cx - ww, y, ww * 2, segH * 0.65);

    // inner dark separator
    g.fillStyle = cBg;
    g.globalAlpha = 1;
    g.fillRect(cx - ww * 0.3, y + segH * 0.65, ww * 0.6, segH * 0.35);

    // tiny white dot/sparkle along the spine
    if (e > 0.35) {
      g.fillStyle = '#fff';
      g.beginPath();
      g.arc(cx, y + segH * 0.3, 1.5 + e * 2.5 * react, 0, Math.PI * 2);
      g.fill();
    }
  }
  g.globalAlpha = 1;

  // 5. Small eyeballs — blink on snare/hat/high
  for (const eye of cachedPlan.smallEyes) {
    const e = analysis ? analysis.bins[eye.freqBin] : 0.2;
    // blink is driven by high energy + phase; at moderate audio the eye mostly stays open, snaps closed on transients
    const blink = Math.max(0, Math.min(1, (high * 1.6 + (analysis ? analysis.rms : 0.1) * 0.6) * (0.5 + 0.5 * Math.sin(t * eye.blinkSpeed * (0.6 + 0.4 * motion) + eye.phase)) - 0.3));
    drawEye(g, eye.x, eye.y, eye.r, eye.hue, blink, e, custom);
  }

  // 6. Large right-side radial starburst eyeball
  const bigX = w * 0.78, bigY = h * 0.52;
  const bigR = w * 0.13 + rms * 10 * react;

  // Radial burst lines (cyan lashes)
  g.strokeStyle = custom ? state.secondary : '#28c8ff';
  g.lineWidth = 1.5;
  const lashCount = 64;
  for (let i = 0; i < lashCount; i++) {
    const a = (i / lashCount) * Math.PI * 2 + t * cachedPlan.irisSpeed * 0.4 * motion;
    const e = analysis ? analysis.bins[Math.floor((i / lashCount) * 200)] : 0.2;
    const len = bigR * (0.85 + e * 0.9 * react);
    g.beginPath();
    g.moveTo(bigX, bigY);
    g.lineTo(bigX + Math.cos(a) * len, bigY + Math.sin(a) * len);
    g.stroke();
  }

  // big iris
  g.fillStyle = custom ? state.primary : '#3ac850';
  g.beginPath(); g.arc(bigX, bigY, bigR * 0.55, 0, Math.PI * 2); g.fill();
  g.fillStyle = custom ? state.secondary : '#7a3a10';
  g.beginPath(); g.arc(bigX, bigY, bigR * 0.38, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#0a0a0a';
  g.beginPath(); g.arc(bigX, bigY, bigR * (0.16 + rms * 0.1 * react), 0, Math.PI * 2); g.fill();
  g.fillStyle = '#fff';
  g.beginPath(); g.arc(bigX - bigR * 0.12, bigY - bigR * 0.12, bigR * 0.08, 0, Math.PI * 2); g.fill();

  // 7. Bottom glitch blocks
  for (const b of cachedPlan.glitchBlocks) {
    g.fillStyle = custom ? state.secondary : `hsl(${b.hue}, 70%, 45%)`;
    g.fillRect(b.x, b.y, b.w, b.h);
  }

  // 8. Subtle scanlines
  g.fillStyle = 'rgba(0,0,0,0.14)';
  for (let y = 0; y < h; y += 3) g.fillRect(0, y, w, 1);

  // 9. Bright flash on snare
  if (high > 0.45) {
    g.fillStyle = custom ? state.primary : '#ff5a4a';
    g.globalAlpha = Math.min(0.14, rms * 0.25);
    g.fillRect(0, 0, w, h);
    g.globalAlpha = 1;
  }
}