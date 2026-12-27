// src/visualizers/strange-projectors.js
// Nested CRT tunnel + rainbow smear curtains + central matrix payload.
// Randomness controls: tunnel geometry, curtain density and color palette,
// payload type, and glitch bar distribution.

import { makeSeed, makeRng, pick } from './seed-utils.js';

let cachedSeed = 0, cachedRandomness = -1, cachedSalt = 0;
let cachedPlan = null;

const PAYLOAD_TYPES = ['bars', 'dither', 'glyph', 'mandala', 'terrain'];

function buildPlan(rng, w, h, randomness) {
  const ringCount = 6 + Math.floor(rng() * 4);
  const ringRadii = [];
  for (let i = 0; i < ringCount; i++) {
    ringRadii.push(0.12 + (i / ringCount) * (0.28 + rng() * 0.15));
  }

  const stripCount = 160 + Math.floor(rng() * 60);
  const stripHues = [];
  for (let i = 0; i < stripCount; i++) {
    stripHues.push(Math.floor(rng() * 360));
  }

  const payloadType = pick(rng, PAYLOAD_TYPES);
  const glitchSlices = Math.floor(8 + randomness * 40);

  return { ringCount, ringRadii, stripCount, stripHues, payloadType, glitchSlices };
}

export default function strangeProjectors({ g, w, h, t, analysis, analysisState, state }) {
  const react = state.reactivity / 0.75;
  const randomness = Math.max(0, Math.min(1, state.randomness));
  const seed = makeSeed('strange-projectors', state, analysis);

  if (seed !== cachedSeed || randomness !== cachedRandomness || state.variationSalt !== cachedSalt) {
    cachedSeed = seed;
    cachedRandomness = randomness;
    cachedSalt = state.variationSalt;
    cachedPlan = buildPlan(makeRng(seed), w, h, randomness);
  }

  const cx = w / 2, cy = h / 2;
  g.fillStyle = '#06020a';
  g.fillRect(0, 0, w, h);

  // rainbow smear curtains top & bottom
  const topH = h * 0.26;
  const sw = w / cachedPlan.stripCount;
  for (let i = 0; i < cachedPlan.stripCount; i++) {
    const e = analysis ? analysis.bins[Math.floor((i / cachedPlan.stripCount) * 255)] : 0.2;
    const hue = (cachedPlan.stripHues[i] + t * 80) % 360;
    const len = topH * (0.25 + e * 0.95 * react) * (0.6 + 0.4 * Math.sin(i * 0.3 + t * 4));
    g.fillStyle = `hsla(${hue}, 100%, ${50 + e * 25}%, ${0.35 + e * 0.6})`;
    g.fillRect(i * sw, 0, sw * 0.9, len);

    // bottom mirrored
    const lenB = topH * (0.25 + e * 0.95 * react) * (0.6 + 0.4 * Math.cos(i * 0.3 + t * 4));
    g.fillStyle = `hsla(${(hue + 180) % 360}, 100%, ${50 + e * 25}%, ${0.35 + e * 0.6})`;
    g.fillRect(i * sw, h - lenB, sw * 0.9, lenB);
  }

  // nested rounded square tunnel rings
  for (let i = cachedPlan.ringCount - 1; i >= 0; i--) {
    const p = cachedPlan.ringRadii[i];
    const padX = w * p;
    const padY = h * (p * 0.85);
    const rw = w - padX * 2, rh = h - padY * 2;
    const rad = 40 + p * 60;

    g.strokeStyle = `hsla(${(i * 45 + t * 60) % 360}, 100%, 60%, ${0.55 + (analysis ? analysis.high : 0.2) * 0.4})`;
    g.lineWidth = 4 + (1 - p) * 6;

    g.beginPath();
    if (g.roundRect) g.roundRect(padX, padY, rw, rh, rad);
    else g.rect(padX, padY, rw, rh);
    g.stroke();

    // RGB offsets
    g.strokeStyle = 'rgba(255,30,120,0.35)'; g.lineWidth = 2;
    g.beginPath();
    if (g.roundRect) g.roundRect(padX - 4, padY - 2, rw, rh, rad);
    else g.rect(padX - 4, padY - 2, rw, rh);
    g.stroke();

    g.strokeStyle = 'rgba(0,200,255,0.35)';
    g.beginPath();
    if (g.roundRect) g.roundRect(padX + 4, padY + 2, rw, rh, rad);
    else g.rect(padX + 4, padY + 2, rw, rh);
    g.stroke();
  }

  // central payload
  const coreW = w * 0.44, coreH = h * 0.34;
  const coreX = cx - coreW / 2, coreY = cy - coreH / 2;

  g.save();
  g.beginPath();
  if (g.roundRect) g.roundRect(coreX, coreY, coreW, coreH, 22);
  else g.rect(coreX, coreY, coreW, coreH);
  g.clip();

  const payload = cachedPlan.payloadType;

  if (payload === 'bars') {
    g.fillStyle = '#0a0a06';
    g.fillRect(coreX, coreY, coreW, coreH);
    const rows = 30, rowH = coreH / rows;
    for (let r = 0; r < rows; r++) {
      const e = analysis ? analysis.bins[(r * 3) % 256] : 0.25;
      const y = coreY + r * rowH;
      const offset = (r % 2) * 0.5;
      for (let b = -1; b < 4; b++) {
        const bw = (coreW / 4) * (0.6 + 0.4 * Math.sin(r * 0.9 + b + t * 2));
        const bx = coreX + (b + offset) * (coreW / 4);
        const active = (Math.sin(r * 1.3 + b * 2.1 + t * 3) * 0.5 + 0.5) < (0.35 + e * 0.65 * react);
        g.fillStyle = active ? `hsl(${52 + e * 18}, 100%, ${55 + e * 20}%)` : '#2a2208';
        g.fillRect(bx + 2, y + 2, bw - 4, rowH - 4);
      }
    }
  } else if (payload === 'dither') {
    const grad = g.createLinearGradient(coreX, coreY, coreX, coreY + coreH);
    grad.addColorStop(0, '#173a1c'); grad.addColorStop(0.5, '#2e7a3d'); grad.addColorStop(1, '#0d2410');
    g.fillStyle = grad; g.fillRect(coreX, coreY, coreW, coreH);
    const cols = 60, rows = 44;
    const cw = coreW / cols, ch = coreH / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const e = analysis ? analysis.bins[(c * 3 + r) % 256] : 0.15;
        const px = coreX + c * cw, py = coreY + r * ch;
        const wave = Math.sin(c * 0.3 + t * 2) * Math.cos(r * 0.25 - t * 1.5);
        const v = 0.5 + wave * 0.5 + e * 0.5;
        if (v > 0.5) {
          g.fillStyle = `rgba(180,255,140,${0.25 + v * 0.6})`;
          g.fillRect(px, py, cw * 0.7, ch * 0.6);
        }
      }
    }
  } else if (payload === 'glyph') {
    g.fillStyle = '#0a0612'; g.fillRect(coreX, coreY, coreW, coreH);
    const glyphCount = 6;
    for (let i = 0; i < glyphCount; i++) {
      const gx = coreX + ((i % 3) / 3) * coreW + coreW / 6;
      const gy = coreY + (Math.floor(i / 3) / 2) * coreH + coreH / 4;
      const sz = Math.min(coreW, coreH) * (0.18 + (analysis ? analysis.bins[(i * 30) % 256] * 0.14 : 0.04));
      g.strokeStyle = `hsl(${(i * 60 + t * 50) % 360}, 100%, 65%)`;
      g.lineWidth = 3;
      // stepped fret
      g.beginPath();
      const half = sz / 2, step = sz / 6;
      let x = gx - half, y = gy - half;
      g.moveTo(x, y);
      for (let k = 0; k < 3; k++) {
        x += step; g.lineTo(x, y);
        y += step; g.lineTo(x, y);
        x += step; g.lineTo(x, y);
        y -= step; g.lineTo(x, y);
      }
      g.stroke();
    }
  } else if (payload === 'mandala') {
    g.fillStyle = '#12060a'; g.fillRect(coreX, coreY, coreW, coreH);
    const mcx = coreX + coreW / 2, mcy = coreY + coreH / 2;
    const mr = Math.min(coreW, coreH) * 0.38;
    g.strokeStyle = '#fff'; g.lineWidth = 2;
    g.beginPath(); g.arc(mcx, mcy, mr, 0, Math.PI * 2); g.stroke();
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + t * 0.4;
      const e = analysis ? analysis.bins[(i * 15) % 256] : 0.2;
      g.strokeStyle = `hsl(${(i * 22 + t * 50) % 360},100%,60%)`;
      g.beginPath();
      g.moveTo(mcx + Math.cos(a) * mr * 0.3, mcy + Math.sin(a) * mr * 0.3);
      g.lineTo(mcx + Math.cos(a) * mr * (0.8 + e * 0.4), mcy + Math.sin(a) * mr * (0.8 + e * 0.4));
      g.stroke();
    }
    g.fillStyle = '#fff';
    g.beginPath(); g.arc(mcx, mcy, mr * 0.15, 0, Math.PI * 2); g.fill();
  } else {
    // terrain
    g.fillStyle = '#06060a'; g.fillRect(coreX, coreY, coreW, coreH);
    const rows = 28;
    for (let r = 0; r < rows; r++) {
      g.beginPath();
      for (let c = 0; c <= 80; c++) {
        const u = c / 80;
        const e = analysis ? analysis.bins[Math.floor(u * 255)] : 0.2;
        const y = coreY + r * (coreH / rows) + Math.sin(u * 12 + t * 2 + r * 0.3) * e * 30;
        c === 0 ? g.moveTo(coreX + u * coreW, y) : g.lineTo(coreX + u * coreW, y);
      }
      g.strokeStyle = `hsl(${120 + r * 4 + t * 40}, 90%, ${45 + r * 1.2}%)`;
      g.lineWidth = 1.2;
      g.stroke();
    }
  }
  g.restore();

  // inner frame
  g.strokeStyle = '#fff'; g.lineWidth = 3;
  g.beginPath();
  if (g.roundRect) g.roundRect(coreX, coreY, coreW, coreH, 22);
  else g.rect(coreX, coreY, coreW, coreH);
  g.stroke();

  // scanlines
  g.fillStyle = 'rgba(0,0,0,0.18)';
  for (let y = 0; y < h; y += 3) g.fillRect(0, y, w, 1);

  // transient glitch slices
  const lane = analysisState ? analysisState.laneHits : {};
  if ((lane.snare || 0) > 0.35 || randomness > 0.8) {
    for (let i = 0; i < cachedPlan.glitchSlices; i++) {
      const y = Math.random() * h;
      const hh = 2 + Math.random() * 6;
      g.fillStyle = `hsla(${Math.random() * 360}, 100%, 60%, 0.35)`;
      g.fillRect(0, y, w, hh);
    }
  }
}