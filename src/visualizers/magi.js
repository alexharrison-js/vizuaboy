// src/visualizers/magi.js
// NERV MAGI-inspired defense screen visualizer (reactive + randomized).

import { makeSeed, makeRng, pick } from './seed-utils.js';

let cachedSeed = 0, cachedRandomness = -1, cachedSalt = 0;
let cachedPlan = null;

const SUB_SYSTEMS = ['MELCHIOR 1', 'BALTHASAR 2', 'CASPER 3', 'MAGI 01', 'MAGI 02', 'MAGI 03'];

function buildPlan(rng, w, h, randomness) {
  const defType = pick(rng, ['TYPE-A', 'TYPE-B', 'TYPE-C', 'TYPE-D', 'TYPE-Ω']);
  const subLabels = [
    pick(rng, SUB_SYSTEMS),
    pick(rng, SUB_SYSTEMS),
    pick(rng, SUB_SYSTEMS),
    pick(rng, SUB_SYSTEMS),
    pick(rng, SUB_SYSTEMS),
    pick(rng, SUB_SYSTEMS),
  ];
  const rotSpeed = (rng() > 0.5 ? 1 : -1) * (0.08 + rng() * 0.18);
  const diamondAngle = rng() * Math.PI * 2;
  const ringCount = 6 + Math.floor(rng() * 5);
  const packetCount = 18 + Math.floor(rng() * 20);
  const shieldNumber = String(666 + Math.floor(rng() * 1000)).padStart(3, '0');

  // curved packet arcs on left and right flanks
  const packets = [];
  for (let i = 0; i < packetCount; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const row = Math.floor(i / 2);
    packets.push({
      side,
      yFrac: 0.08 + (row / (packetCount / 2)) * 0.84,
      dashLen: 4 + Math.floor(rng() * 9),
      gap: 3 + Math.floor(rng() * 4),
      phase: rng() * 6.28,
      freqBin: Math.floor(rng() * 256),
      shift: (rng() - 0.5) * 40 * randomness,
    });
  }

  // random jitter offsets when randomness is high
  const jitter = [];
  for (let i = 0; i < 12; i++) {
    jitter.push({
      x: (rng() - 0.5) * 40 * randomness,
      y: (rng() - 0.5) * 24 * randomness,
      rot: (rng() - 0.5) * 0.08 * randomness,
    });
  }

  return {
    defType, subLabels, rotSpeed, diamondAngle, ringCount,
    packets, shieldNumber, jitter,
  };
}

export default function magi({ g, w, h, t, analysis, state }) {
  const react = state.reactivity / 0.75;
  const randomness = Math.max(0, Math.min(1, state.randomness));
  const seed = makeSeed('magi', state, analysis);

  if (seed !== cachedSeed || randomness !== cachedRandomness || state.variationSalt !== cachedSalt) {
    cachedSeed = seed;
    cachedRandomness = randomness;
    cachedSalt = state.variationSalt;
    cachedPlan = buildPlan(makeRng(seed), w, h, randomness);
  }

  const rms = analysis ? analysis.rms : 0.14;
  const low = analysis ? analysis.low : 0.2;
  const mid = analysis ? analysis.mid : 0.2;
  const high = analysis ? analysis.high : 0.2;

  const cx = w / 2;
  const cy = h / 2;

  // 1. Deep dark green-black CRT backdrop
  g.fillStyle = '#050b07';
  g.fillRect(0, 0, w, h);

  // 2. Side telemetry panel frames & packet arcs (cyan/green dashed tracks)
  const sideW = w * 0.185;
  const leftX = w * 0.015;
  const rightX = w - sideW - w * 0.015;

  // Panel borders
  g.strokeStyle = '#1f8a52';
  g.lineWidth = 2;
  g.strokeRect(leftX, h * 0.04, sideW, h * 0.92);
  g.strokeRect(rightX, h * 0.04, sideW, h * 0.92);

  // Curved horizontal packet rows on left/right
  for (const p of cachedPlan.packets) {
    const e = analysis ? analysis.bins[p.freqBin] : 0.2;
    const y = p.yFrac * h;
    const x0 = p.side < 0 ? leftX + 10 : rightX + 10;
    const pw = sideW - 20;

    // slight arc bend
    const bend = Math.sin(y * 0.015 + t * 2 + p.phase) * (6 + e * 12 * react);

    g.strokeStyle = e > 0.42 ? '#8dffd0' : '#2ca667';
    g.lineWidth = 2.2;
    g.setLineDash([p.dashLen, p.gap]);
    g.lineDashOffset = -t * 36 * p.side + p.shift;

    g.beginPath();
    g.moveTo(x0, y);
    g.quadraticCurveTo(x0 + pw / 2, y + bend, x0 + pw, y);
    g.stroke();

    // Highlight packets on beats
    if (e > 0.5) {
      g.setLineDash([]);
      g.strokeStyle = '#e8fff5';
      g.beginPath();
      g.moveTo(x0 + pw * 0.15, y);
      g.lineTo(x0 + pw * 0.85, y);
      g.stroke();
    }
  }
  g.setLineDash([]);

  // 3. Concentric radar rings around center (green/teal + occasional orange warning)
  const baseR = Math.min(w, h) * 0.16;
  for (let i = 0; i < cachedPlan.ringCount; i++) {
    const f = i / cachedPlan.ringCount;
    const rr = baseR + f * Math.min(w, h) * 0.30 + low * 14 * react * (i % 2 ? 1 : -0.5);
    const isWarn = i === Math.floor(cachedPlan.ringCount * 0.45);

    g.strokeStyle = isWarn
      ? `rgba(255, 110, 40, ${0.55 + high * 0.4})`
      : `rgba(28, 130, 88, ${0.35 + (1 - f) * 0.45})`;
    g.lineWidth = isWarn ? 3.2 : 1.6;

    g.beginPath();
    g.arc(cx, cy, rr, 0, Math.PI * 2);
    g.stroke();
  }

  // segmented ring arcs & ticks
  const segR = baseR + Math.min(w, h) * 0.12;
  g.strokeStyle = '#5ee6a8';
  g.lineWidth = 2.2;
  const segCount = 48;
  for (let i = 0; i < segCount; i++) {
    const e = analysis ? analysis.bins[Math.floor((i / segCount) * 180)] : 0.2;
    const a0 = (i / segCount) * Math.PI * 2 + t * 0.15;
    const span = ((0.55 + e * 0.35) / segCount) * Math.PI * 2;
    g.beginPath();
    g.arc(cx, cy, segR + Math.sin(i * 0.4 + t * 2) * 3, a0, a0 + span);
    g.stroke();
  }

  // horizontal/vertical circuit cross-hairs from center to panel edges
  g.strokeStyle = '#2da66e';
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(leftX + sideW, cy);
  g.lineTo(cx - baseR * 2.4, cy);
  g.moveTo(rightX, cy);
  g.lineTo(cx + baseR * 2.4, cy);
  g.stroke();

  // small circuit hooks near horizontal midline
  for (const dir of [-1, 1]) {
    const xEdge = cx + dir * (baseR * 2.2);
    g.beginPath();
    g.moveTo(xEdge, cy);
    g.lineTo(xEdge + dir * 26, cy);
    g.lineTo(xEdge + dir * 26, cy - 18);
    g.lineTo(xEdge + dir * 42, cy - 18);
    g.stroke();

    g.beginPath();
    g.moveTo(xEdge, cy);
    g.lineTo(xEdge + dir * 26, cy);
    g.lineTo(xEdge + dir * 26, cy + 18);
    g.lineTo(xEdge + dir * 42, cy + 18);
    g.stroke();
  }

  // 4. Central RAMIEL-style hexagon / diamond defense screen (orange-red)
  const diamondR = Math.min(w, h) * 0.30 + rms * 22 * react;
  const dAng = cachedPlan.diamondAngle + t * cachedPlan.rotSpeed * 0.25;

  g.save();
  g.translate(cx, cy);
  g.rotate(dAng);

  // Outer glowing red-orange polygon frame
  g.strokeStyle = '#ff4d1a';
  g.lineWidth = 3.2;
  g.shadowColor = '#ff5522';
  g.shadowBlur = 14 + high * 24 * react;

  for (let layer = 0; layer < 3; layer++) {
    const rad = diamondR * (1 - layer * 0.18);
    g.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
      const px = Math.cos(a) * rad;
      const py = Math.sin(a) * rad * 0.85;
      i === 0 ? g.moveTo(px, py) : g.lineTo(px, py);
    }
    g.closePath();
    g.globalAlpha = 0.9 - layer * 0.25;
    g.stroke();
  }
  g.globalAlpha = 1;
  g.shadowBlur = 0;

  // Radial subdivision lines dividing the hexagon into 6 rhombus sectors
  // with MELCHIOR / BALTHASAR / CASPER labels
  const innerR = diamondR * 0.28;
  const outerR = diamondR * 0.82;

  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    g.strokeStyle = '#ff6a2b';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(Math.cos(a) * innerR, Math.sin(a) * innerR * 0.85);
    g.lineTo(Math.cos(a) * outerR, Math.sin(a) * outerR * 0.85);
    g.stroke();

    // Sector label text
    g.save();
    const midA = a + Math.PI / 6;
    const lx = Math.cos(midA) * diamondR * 0.52;
    const ly = Math.sin(midA) * diamondR * 0.45;
    g.translate(lx, ly);
    g.rotate(midA + Math.PI / 2);
    g.fillStyle = '#ffb070';
    g.font = 'bold ' + Math.round(w * 0.011) + 'px ui-monospace,monospace';
    g.textAlign = 'center';
    g.fillText(cachedPlan.subLabels[i % cachedPlan.subLabels.length], 0, 0);
    g.restore();
  }

  // Central core box
  g.fillStyle = 'rgba(15, 6, 4, 0.78)';
  g.strokeStyle = '#ff7a3b';
  g.lineWidth = 2.5;
  const coreBox = diamondR * 0.30;
  g.fillRect(-coreBox, -coreBox * 0.55, coreBox * 2, coreBox * 1.1);
  g.strokeRect(-coreBox, -coreBox * 0.55, coreBox * 2, coreBox * 1.1);

  g.fillStyle = '#ffaa66';
  g.font = 'bold ' + Math.round(w * 0.015) + 'px ui-monospace,monospace';
  g.textAlign = 'center';
  g.fillText('MAGI', 0, -coreBox * 0.1);
  g.fillText('01', 0, coreBox * 0.24);

  g.restore();

  // inner green target circles inside the hexagon
  g.strokeStyle = '#2f9e69';
  g.lineWidth = 1.5;
  for (let k = 1; k <= 3; k++) {
    g.beginPath();
    g.arc(cx, cy, baseR * (0.55 * k), 0, Math.PI * 2);
    g.stroke();
  }

  // 5. Corner HUD boxes (orange borders, dark fill, amber/red text)
  function drawHudBox(x, y, bw, bh, topLine, bottomLine, alignRight = false) {
    g.fillStyle = 'rgba(12, 6, 3, 0.88)';
    g.strokeStyle = '#ff8024';
    g.lineWidth = 3;
    g.fillRect(x, y, bw, bh);
    g.strokeRect(x, y, bw, bh);

    // orange side bars (like reference)
    g.fillStyle = '#ff8024';
    g.fillRect(x - 6, y + 4, 5, bh - 8);
    g.fillRect(x + bw + 1, y + 4, 5, bh - 8);

    // top red/amber label
    g.fillStyle = '#ff5a2a';
    g.font = 'bold ' + Math.round(bh * 0.28) + 'px ui-monospace,monospace';
    g.textAlign = alignRight ? 'right' : 'left';
    const tx = alignRight ? x + bw - 10 : x + 10;
    g.fillText(topLine, tx, y + bh * 0.42);

    // bottom subline / big counter
    g.fillStyle = '#ffb36b';
    g.font = 'bold ' + Math.round(bh * 0.42) + 'px ui-monospace,monospace';
    g.fillText(bottomLine, tx, y + bh * 0.86);
    g.textAlign = 'left';
  }

  const hbW = w * 0.24;
  const hbH = h * 0.095;

  // Top-left box
  drawHudBox(w * 0.015, h * 0.02, hbW, hbH,
    `DANANG ${cachedPlan.defType} DEFENSE SCREEN`,
    'on MAGI-01 ORIGINAL');

  // Top-right box
  const collapseSec = Math.max(1, Math.floor(223231 - t * 30));
  drawHudBox(w - hbW - w * 0.015, h * 0.02, hbW, hbH,
    'TIME REMAINING TO COLLAPSE',
    collapseSec.toLocaleString('en-US') + ' sec.',
    true);

  // Bottom-left box
  drawHudBox(w * 0.015, h - hbH - h * 0.02, hbW, hbH,
    `PROTECT NO. ${cachedPlan.shieldNumber}`,
    'on MAGI-01 ORIGINAL');

  // Bottom-right box
  const sinceSec = Math.floor(7 + (t * 2.4) * (1 + react * 0.5));
  drawHudBox(w - hbW - w * 0.015, h - hbH - h * 0.02, hbW, hbH,
    'TIME SINCE SCREEN RAISED',
    String(sinceSec).padStart(6, '0') + ' sec.',
    true);

  // 6. Subtle CRT scanlines + glow pulse on transients
  g.fillStyle = 'rgba(0,0,0,0.22)';
  for (let y = 0; y < h; y += 3) g.fillRect(0, y, w, 1);

  if (high > 0.45 || (analysis && analysis.rms > 0.28)) {
    g.fillStyle = `rgba(255, 90, 40, ${Math.min(0.16, rms * 0.3)})`;
    g.fillRect(0, 0, w, h);
  }
}