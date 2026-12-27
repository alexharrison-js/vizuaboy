// src/visualizers/angel.js
// Angel core / AT-Field geometric barrier + occult sigil visualizer
// (reactive + randomized).

import { makeSeed, makeRng, pick } from './seed-utils.js';

let cachedSeed = 0, cachedRandomness = -1, cachedSalt = 0;
let cachedPlan = null;

const STATUS_CODES = [
  'PATTERN: BLUE', 'PATTERN: ORANGE', 'PATTERN: RED',
  'PATTERN: GREEN', 'A.T. FIELD: ACTIVE', 'CORE: LOCKED',
  'HARMONICS: 432Hz', 'PHASE: 00', 'BLOOD TYPE: BLUE',
];

function buildPlan(rng, w, h, randomness) {
  // 3 concentric AT-field polygon layers with varying vertex counts
  const fields = [];
  const fieldCount = 3 + Math.floor(randomness * 3);
  for (let i = 0; i < fieldCount; i++) {
    fields.push({
      sides: pick(rng, [6, 8, 8, 12, 16]),
      radiusFactor: 0.55 + i * 0.17,
      rotationSpeed: (rng() > 0.5 ? 1 : -1) * (0.12 + rng() * 0.25),
      phase: rng() * 6.28,
      hue: pick(rng, [8, 18, 352, 28, 340]),
      pulseAmp: 0.08 + rng() * 0.18,
    });
  }

  // floating occult/angelic sigils around the core
  const sigils = [];
  const sigilCount = 6 + Math.floor(rng() * 10);
  for (let i = 0; i < sigilCount; i++) {
    sigils.push({
      type: pick(rng, ['hexagram', 'sephirot', 'eye', 'cross', 'halo', 'seraph']),
      angle: rng() * Math.PI * 2,
      dist: 0.30 + rng() * 0.38,
      size: 22 + rng() * 44,
      speed: (rng() > 0.5 ? 1 : -1) * (0.15 + rng() * 0.35),
      phase: rng() * 6.28,
      freqBin: Math.floor(rng() * 256),
    });
  }

  // light pillars / crosses
  const pillars = [];
  const pillarCount = 2 + Math.floor(rng() * 4);
  for (let i = 0; i < pillarCount; i++) {
    pillars.push({
      angle: rng() * Math.PI * 2,
      len: 0.22 + rng() * 0.28,
      width: 3 + rng() * 8,
      hue: pick(rng, [350, 12, 28]),
    });
  }

  // text telemetry codes
  const status1 = pick(rng, STATUS_CODES);
  const status2 = pick(rng, STATUS_CODES);
  const coreId = 'CORE-0' + (1 + Math.floor(rng() * 9));

  return { fields, sigils, pillars, status1, status2, coreId };
}

// ── SIGIL DRAWERS ──────────────────────────────────────────

function drawHexagram(g, r, t, hue) {
  g.strokeStyle = `hsl(${hue}, 100%, 62%)`;
  g.lineWidth = 2.5;
  g.shadowColor = `hsl(${hue}, 100%, 55%)`;
  g.shadowBlur = 12;
  for (let tri = 0; tri < 2; tri++) {
    g.beginPath();
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + (tri === 0 ? 0 : Math.PI) + t * 0.4;
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      i === 0 ? g.moveTo(x, y) : g.lineTo(x, y);
    }
    g.closePath();
    g.stroke();
  }
  g.shadowBlur = 0;
}

function drawSephirot(g, r, t, hue) {
  g.strokeStyle = `hsl(${hue}, 100%, 64%)`;
  g.lineWidth = 2;
  // Tree-of-life-like nodes
  const nodes = [
    [0, -1], [-0.55, -0.55], [0.55, -0.55],
    [-0.7, 0], [0.7, 0],
    [-0.55, 0.55], [0.55, 0.55], [0, 1],
  ];
  for (let i = 0; i < nodes.length; i++) {
    const [nx, ny] = nodes[i];
    for (let j = i + 1; j < nodes.length; j++) {
      const [mx, my] = nodes[j];
      const dx = nx - mx, dy = ny - my;
      if (Math.hypot(dx, dy) < 1.25) {
        g.beginPath();
        g.moveTo(nx * r, ny * r);
        g.lineTo(mx * r, my * r);
        g.stroke();
      }
    }
  }
  for (const [nx, ny] of nodes) {
    const pulse = 0.7 + 0.3 * Math.sin(t * 4 + nx * 5 + ny * 5);
    g.fillStyle = `hsl(${hue}, 100%, ${65 + pulse * 20}%)`;
    g.beginPath();
    g.arc(nx * r, ny * r, r * 0.12 * pulse, 0, Math.PI * 2);
    g.fill();
  }
}

function drawAngelEye(g, r, t, energy) {
  // Elongated angelic eye
  g.strokeStyle = '#ff4a1a';
  g.lineWidth = 2.5;
  g.beginPath();
  g.moveTo(-r, 0);
  g.quadraticCurveTo(0, -r * 0.9, r, 0);
  g.quadraticCurveTo(0, r * 0.9, -r, 0);
  g.stroke();

  g.fillStyle = '#1a0505';
  g.beginPath();
  g.arc(0, 0, r * 0.42, 0, Math.PI * 2);
  g.fill();

  g.fillStyle = '#ffaa33';
  g.beginPath();
  g.arc(0, 0, r * (0.16 + energy * 0.16), 0, Math.PI * 2);
  g.fill();

  // eyelashes
  g.strokeStyle = '#ff6633';
  g.lineWidth = 1.8;
  for (let i = -3; i <= 3; i++) {
    const a = (i / 8) * Math.PI;
    g.beginPath();
    g.moveTo(Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.5);
    g.lineTo(Math.cos(a) * r * 0.95, Math.sin(a) * r * 0.95);
    g.stroke();
  }
}

function drawCrossPillar(g, len, width, hue) {
  g.strokeStyle = `hsl(${hue}, 100%, 60%)`;
  g.shadowColor = `hsl(${hue}, 100%, 55%)`;
  g.shadowBlur = 14;
  g.lineWidth = width;
  g.beginPath();
  g.moveTo(0, -len);
  g.lineTo(0, len);
  g.stroke();
  // crossbar
  g.beginPath();
  g.moveTo(-len * 0.28, -len * 0.35);
  g.lineTo(len * 0.28, -len * 0.35);
  g.stroke();
  g.shadowBlur = 0;
}

function drawHalo(g, r, t, hue) {
  g.strokeStyle = `hsl(${hue}, 100%, 62%)`;
  g.lineWidth = 3;
  g.beginPath();
  g.ellipse(0, 0, r, r * 0.28, 0, 0, Math.PI * 2);
  g.stroke();
  // spokes
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + t * 0.4;
    g.beginPath();
    g.moveTo(Math.cos(a) * r * 0.9, Math.sin(a) * r * 0.25);
    g.lineTo(Math.cos(a) * r * 1.15, Math.sin(a) * r * 0.32);
    g.stroke();
  }
}

function drawSeraphWings(g, r, t) {
  g.strokeStyle = '#ff4a22';
  g.lineWidth = 2.2;
  for (const dir of [-1, 1]) {
    for (let f = 0; f < 4; f++) {
      g.beginPath();
      g.moveTo(0, 0);
      g.quadraticCurveTo(dir * r * 0.7, -r * (0.3 + f * 0.25) + Math.sin(t * 3 + f) * 6, dir * r * 1.25, -r * (0.2 + f * 0.22));
      g.stroke();
    }
  }
}

export default function angel({ g, w, h, t, analysis, analysisState, state }) {
  const react = state.reactivity / 0.75;
  const randomness = Math.max(0, Math.min(1, state.randomness));
  const seed = makeSeed('angel', state, analysis);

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
  const lane = analysisState ? analysisState.laneHits : {};

  const cx = w / 2;
  const cy = h / 2;

  // 1. Dark crimson-black background
  g.fillStyle = '#080205';
  g.fillRect(0, 0, w, h);

  // subtle radial crimson aura
  const bgGrad = g.createRadialGradient(cx, cy, 10, cx, cy, Math.max(w, h) * 0.65);
  bgGrad.addColorStop(0, `rgba(255, 50, 20, ${0.24 + rms * 0.25})`);
  bgGrad.addColorStop(0.55, 'rgba(90, 0, 20, 0.14)');
  bgGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  g.fillStyle = bgGrad;
  g.fillRect(0, 0, w, h);

  // 2. Light pillars / crosses emanating from center
  g.save();
  g.translate(cx, cy);
  for (const p of cachedPlan.pillars) {
    g.save();
    g.rotate(p.angle + t * 0.25);
    drawCrossPillar(g, p.len * h * (0.8 + rms * 0.3 * react), p.width, p.hue);
    g.restore();
  }
  g.restore();

  // 3. Expanding AT-Field polygons
  const baseR = Math.min(w, h) * 0.24;
  for (let i = cachedPlan.fields.length - 1; i >= 0; i--) {
    const f = cachedPlan.fields[i];
    const e = analysis ? analysis.bins[(i * 45) % 256] : 0.2;
    const pulse = 1 + Math.sin(t * 3.2 + f.phase) * f.pulseAmp + e * 0.24 * react;

    g.save();
    g.translate(cx, cy);
    g.rotate(t * f.rotationSpeed + f.phase);
    g.strokeStyle = `hsla(${f.hue}, 100%, 60%, ${0.55 + e * 0.4})`;
    g.shadowColor = `hsl(${f.hue}, 100%, 55%)`;
    g.shadowBlur = 14 + high * 20 * react;
    g.lineWidth = 3 + (1 - i / cachedPlan.fields.length) * 3;

    const rad = baseR * f.radiusFactor * pulse + (analysis ? analysis.low * 40 * react : 0);
    g.beginPath();
    for (let v = 0; v < f.sides; v++) {
      const a = (v / f.sides) * Math.PI * 2;
      const px = Math.cos(a) * rad;
      const py = Math.sin(a) * rad * 0.86;
      v === 0 ? g.moveTo(px, py) : g.lineTo(px, py);
    }
    g.closePath();
    g.stroke();

    // inner geometric echo
    g.lineWidth = 1.2;
    g.strokeStyle = `hsla(${(f.hue + 20) % 360}, 100%, 70%, 0.35)`;
    g.beginPath();
    for (let v = 0; v < f.sides; v++) {
      const a = (v / f.sides) * Math.PI * 2 + Math.PI / f.sides;
      const px = Math.cos(a) * rad * 0.78;
      const py = Math.sin(a) * rad * 0.78 * 0.86;
      v === 0 ? g.moveTo(px, py) : g.lineTo(px, py);
    }
    g.closePath();
    g.stroke();

    g.shadowBlur = 0;
    g.restore();
  }

  // 4. Occult sigils orbiting the core
  for (const s of cachedPlan.sigils) {
    const e = analysis ? analysis.bins[s.freqBin] : 0.2;
    const a = s.angle + t * s.speed;
    const dist = Math.min(w, h) * s.dist * (1 + e * 0.14 * react);
    const sx = cx + Math.cos(a) * dist;
    const sy = cy + Math.sin(a) * dist * 0.9;
    const sz = s.size * (0.8 + e * 0.45 * react);

    g.save();
    g.translate(sx, sy);
    g.globalAlpha = 0.65 + e * 0.35;
    if (s.type === 'hexagram') drawHexagram(g, sz, t + s.phase, 20);
    else if (s.type === 'sephirot') drawSephirot(g, sz * 0.85, t + s.phase, 350);
    else if (s.type === 'eye') drawAngelEye(g, sz, t, e);
    else if (s.type === 'cross') drawCrossPillar(g, sz, 4, 12);
    else if (s.type === 'halo') drawHalo(g, sz, t, 32);
    else drawSeraphWings(g, sz, t + s.phase);
    g.restore();
  }
  g.globalAlpha = 1;

  // 5. Central Angel Core (bright iris/eye/orb)
  const coreR = Math.min(w, h) * (0.095 + rms * 0.04 * react);
  const corePulse = 1 + Math.sin(t * 6) * 0.06 + (lane.kick || 0) * 0.25 * react;

  // glow
  const coreGlow = g.createRadialGradient(cx, cy, 0, cx, cy, coreR * 3.2);
  coreGlow.addColorStop(0, `rgba(255, 240, 190, ${0.95})`);
  coreGlow.addColorStop(0.25, `rgba(255, 140, 40, ${0.85})`);
  coreGlow.addColorStop(0.55, `rgba(255, 40, 20, ${0.42})`);
  coreGlow.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = coreGlow;
  g.beginPath();
  g.arc(cx, cy, coreR * 3.2, 0, Math.PI * 2);
  g.fill();

  // white-hot core
  g.fillStyle = '#fff7dc';
  g.beginPath();
  g.arc(cx, cy, coreR * corePulse * 0.45, 0, Math.PI * 2);
  g.fill();

  // core rings
  g.strokeStyle = '#ff4a1a';
  g.lineWidth = 3;
  g.beginPath();
  g.arc(cx, cy, coreR * corePulse, 0, Math.PI * 2);
  g.stroke();

  g.strokeStyle = '#ffb055';
  g.lineWidth = 1.6;
  g.beginPath();
  g.arc(cx, cy, coreR * 1.4 * corePulse, 0, Math.PI * 2);
  g.stroke();

  // 6. HUD telemetry readouts
  g.save();
  g.fillStyle = '#ff5a22';
  g.font = 'bold ' + Math.round(w * 0.013) + 'px ui-monospace,monospace';
  g.textAlign = 'left';
  g.fillText(cachedPlan.status1, w * 0.04, h * 0.08);
  g.fillText(cachedPlan.coreId, w * 0.04, h * 0.115);
  g.fillStyle = '#ffaa55';
  g.fillText('A.T. FIELD: ' + (high > 0.4 ? 'RESONATING' : 'STABLE'), w * 0.04, h * 0.15);

  g.textAlign = 'right';
  g.fillStyle = '#ff5a22';
  g.fillText(cachedPlan.status2, w - w * 0.04, h * 0.08);
  g.fillText('WAVE: ' + (432 + Math.floor(t * 12) % 64) + ' Hz', w - w * 0.04, h * 0.115);
  g.fillStyle = '#ffaa55';
  g.fillText('ANGEL: ' + (1 + (Math.floor((t / 5) % 17))), w - w * 0.04, h * 0.15);
  g.restore();

  // 7. CRT scanlines + red flash on transients
  g.fillStyle = 'rgba(0,0,0,0.22)';
  for (let y = 0; y < h; y += 3) g.fillRect(0, y, w, 1);

  if (high > 0.45 || rms > 0.3 || (lane.snare || 0) > 0.4) {
    g.fillStyle = `rgba(255, 40, 20, ${Math.min(0.18, rms * 0.4)})`;
    g.fillRect(0, 0, w, h);
  }
}