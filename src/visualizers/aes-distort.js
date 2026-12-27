// src/visualizers/aes-distort.js
// Inspired by @_aes1r_ (IG) chromatic smear / pixel-sorted distortion.
// Applies horizontal chroma-split smear to the uploaded background image or
// video; if no background, draws default concentric glowing circles as the
// source. Audio drives smear width, band height, and chroma shift.
// Randomness reseeds band positions, hue shifts, smear distribution.

import { makeSeed, makeRng } from './seed-utils.js';

let cachedSeed = 0, cachedRandomness = -1, cachedSalt = 0;
let cachedPlan = null;
let srcCanvas = null, srcCtx = null;
let outCanvas = null, outCtx = null;

function buildPlan(rng, w, h, randomness) {
  // horizontal smear bands (pink/mint/green like reference)
  const bands = [];
  const count = 18 + Math.floor(randomness * 20);
  for (let i = 0; i < count; i++) {
    bands.push({
      yFrac: rng(),
      heightFrac: 0.02 + rng() * 0.14,
      hue: rng() < 0.5 ? 320 + rng() * 40 : 120 + rng() * 40, // pink or mint/green
      speed: (rng() > 0.5 ? 1 : -1) * (0.2 + rng() * 0.6),
      phase: rng() * 6.28,
      offset: (rng() - 0.5) * w * 0.3,
      alpha: 0.4 + rng() * 0.4,
      smear: 0.3 + rng() * 0.7,
    });
  }
  // dark corrupted bands (purple/green like the tree image)
  const darkBands = [];
  for (let i = 0; i < 8; i++) {
    darkBands.push({
      yFrac: rng(),
      heightFrac: 0.03 + rng() * 0.12,
      hue: 270 + rng() * 40, // purple
      phase: rng() * 6.28,
    });
  }
  return { bands, darkBands };
}

function drawDefaultSource(ctx, w, h, t, analysis, state, custom) {
  // concentric glowing circles (default when no background media uploaded)
  ctx.fillStyle = custom && state.bg !== '#101116' ? state.bg : '#06040a';
  ctx.fillRect(0, 0, w, h);

  const cx = w / 2, cy = h / 2;
  const rms = analysis ? analysis.rms : 0.15;

  for (let i = 0; i < 10; i++) {
    const rr = Math.min(w, h) * (0.06 + i * 0.055) * (1 + rms * 0.08 * Math.sin(t * 2 + i));
    ctx.strokeStyle = custom
      ? (i % 2 === 0 ? state.primary : state.secondary)
      : `hsl(${(i * 30 + t * 20) % 360}, 85%, ${55 + i * 2}%)`;
    ctx.lineWidth = 3 + i * 0.4;
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    ctx.arc(cx, cy, rr, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

export default function aesDistort({ g, w, h, t, analysis, state }) {
  const react = state.reactivity / 0.75;
  const motion = state.motion;
  const randomness = Math.max(0, Math.min(1, state.randomness));
  const seed = makeSeed('aes-distort', state, analysis);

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

  if (!srcCanvas || srcCanvas.width !== w || srcCanvas.height !== h) {
    srcCanvas = document.createElement('canvas');
    srcCanvas.width = w; srcCanvas.height = h;
    srcCtx = srcCanvas.getContext('2d', { willReadFrequently: true });
    outCanvas = document.createElement('canvas');
    outCanvas.width = w; outCanvas.height = h;
    outCtx = outCanvas.getContext('2d', { willReadFrequently: true });
  }

  // Draw source: uploaded background or default concentric circles
  if (state.bgMedia) {
    // Use the background media's current distorted frame from the main canvas
    // (bgDrawn was already called by visual-engine before us)
    srcCtx.clearRect(0, 0, w, h);
    srcCtx.drawImage(g.canvas, 0, 0);
  } else {
    drawDefaultSource(srcCtx, w, h, t, analysis, state, custom);
  }

  // Apply horizontal chroma-split smear distortion to outCanvas
  outCtx.clearRect(0, 0, w, h);

  // 1. Base image
  outCtx.globalCompositeOperation = 'source-over';
  outCtx.globalAlpha = 1;
  outCtx.drawImage(srcCanvas, 0, 0);

  // 2. Horizontal smear bands — pink/mint/green streaks pulled across
  for (const b of cachedPlan.bands) {
    const y = b.yFrac * h;
    const bh = b.heightFrac * h * (0.8 + rms * 0.6 * react);
    const e = analysis ? analysis.bins[Math.floor(b.yFrac * 255)] : 0.2;

    // smear the slice horizontally
    const srcY = Math.max(0, Math.min(h - bh, y));
    const smearW = w * (b.smear + high * 0.4 * react);
    const drift = motion > 0.001 ? Math.sin(t * b.speed * motion + b.phase) * 80 * motion : 0;

    outCtx.save();
    outCtx.globalCompositeOperation = 'lighter';
    outCtx.globalAlpha = b.alpha * (0.6 + e * 0.7);
    // stretch the band horizontally (smear)
    outCtx.drawImage(srcCanvas, 0, srcY, w, bh, b.offset + drift, srcY, smearW, bh);
    outCtx.drawImage(srcCanvas, 0, srcY, w * 0.3, bh, b.offset - w * 0.3 + drift, srcY, w * 0.3, bh);
    outCtx.restore();

    // color tint overlay (pink or mint)
    outCtx.save();
    outCtx.globalCompositeOperation = 'screen';
    outCtx.fillStyle = custom
      ? (Math.floor(b.yFrac * 4) % 2 === 0 ? state.primary : state.secondary)
      : `hsl(${b.hue}, 85%, 65%)`;
    outCtx.globalAlpha = 0.18 + e * 0.22 * react;
    outCtx.fillRect(0, srcY, w, bh);
    outCtx.restore();
  }

  // 3. Dark corrupted bands (purple/green foliage feel)
  for (const d of cachedPlan.darkBands) {
    const y = d.yFrac * h;
    const bh = d.heightFrac * h;
    const e = analysis ? analysis.bins[Math.floor(d.yFrac * 200)] : 0.2;

    outCtx.save();
    outCtx.globalCompositeOperation = 'multiply';
    outCtx.fillStyle = custom ? state.grid : `hsl(${d.hue}, 60%, 22%)`;
    outCtx.globalAlpha = 0.55 + e * 0.3;
    outCtx.fillRect(0, y, w, bh);
    outCtx.restore();
  }

  // 4. Chromatic split ghosts
  const split = Math.round((4 + rms * 26) * react * (0.6 + 0.4 * motion));
  outCtx.save();
  outCtx.globalCompositeOperation = 'lighter';
  outCtx.globalAlpha = 0.35;
  outCtx.filter = 'sepia(1) saturate(10) hue-rotate(-50deg)';
  outCtx.drawImage(srcCanvas, -split, 0);
  outCtx.filter = 'sepia(1) saturate(10) hue-rotate(50deg)';
  outCtx.drawImage(srcCanvas, split, 0);
  outCtx.filter = 'none';
  outCtx.restore();

  // 5. Horizontal scanline re-distribution (pull every 8th row)
  outCtx.save();
  outCtx.globalCompositeOperation = 'source-over';
  const drift2 = motion > 0.001 ? Math.sin(t * 1.2 * motion) * 20 * motion : 0;
  for (let row = 0; row < h; row += 10) {
    const srcY = row;
    const destY = row + Math.round(Math.sin(row * 0.05 + t * 2 * motion) * 4 * motion + drift2);
    outCtx.drawImage(srcCanvas, 0, srcY, w, 4, 0, destY, w, 4);
  }
  outCtx.restore();

  // 6. Draw final distorted image to main canvas
  g.drawImage(outCanvas, 0, 0);

  // 7. Subtle scanlines + flash
  g.fillStyle = 'rgba(0,0,0,0.14)';
  for (let y = 0; y < h; y += 3) g.fillRect(0, y, w, 1);

  if (high > 0.45 || rms > 0.28) {
    g.fillStyle = custom ? state.primary : '#ff8ad0';
    g.globalAlpha = Math.min(0.16, rms * 0.3);
    g.fillRect(0, 0, w, h);
    g.globalAlpha = 1;
  }
}