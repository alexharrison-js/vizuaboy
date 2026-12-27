// src/visualizers/angel.js
// Evangelion NERV Emergency / A.T. Field / MAGI Lockdown UI visualizer.
// Reacts to audio like Dashboard: 7-segment clock, hexagonal AT-Field honeycomb,
// mental toxicity bar charts, psychographic tangled line graph, hazard stripes,
// emergency banners, and sub-system core panels (MELCHIOR-1, BALTHASAR-2, CASPER-3).

import { makeSeed, makeRng, pick } from './seed-utils.js';

let cachedSeed = 0, cachedRandomness = -1, cachedSalt = 0;
let cachedPlan = null;

const MODES = ['EMERGENCY RED', 'SECURITY LOCKDOWN', 'PATTERN BLUE', 'A.T. FIELD MAX'];
const SUBS = ['MELCHIOR · 1', 'BALTHASAR · 2', 'CASPER · 3'];

function buildPlan(rng, w, h, randomness) {
  const mode = pick(rng, MODES);
  const hexCols = 12 + Math.floor(rng() * 6);
  const hexRows = 4 + Math.floor(rng() * 3);
  const subLabels = [pick(rng, SUBS), pick(rng, SUBS), pick(rng, SUBS)];
  const tracePoints = 60 + Math.floor(randomness * 30);

  // tangled psychographic graph points
  const graph = [];
  for (let i = 0; i < tracePoints; i++) {
    graph.push({
      x: i / tracePoints,
      y: 0.15 + rng() * 0.7,
      phase: rng() * 6.28,
      speed: 1.5 + rng() * 2.5,
      freqBin: Math.floor(rng() * 256),
    });
  }

  const hexes = [];
  for (let r = 0; r < hexRows; r++) {
    for (let c = 0; c < hexCols; c++) {
      hexes.push({
        r, c,
        offset: r % 2 === 0 ? 0 : 0.5,
        phase: rng() * 6.28,
        freqBin: Math.floor(((r * hexCols + c) / (hexRows * hexCols)) * 256),
      });
    }
  }

  return {
    mode, hexCols, hexRows, subLabels, graph, hexes,
    codeNum: 100 + Math.floor(rng() * 899),
    battery: 70 + Math.floor(rng() * 30),
  };
}

function drawHex(g, cx, cy, r) {
  g.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    const px = cx + Math.cos(a) * r;
    const py = cy + Math.sin(a) * r * 0.86;
    i === 0 ? g.moveTo(px, py) : g.lineTo(px, py);
  }
  g.closePath();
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

  const isRed = cachedPlan.mode === 'EMERGENCY RED' || cachedPlan.mode === 'SECURITY LOCKDOWN';
  const accent = isRed ? '#ff1e1e' : '#ff8a00';
  const accentBright = isRed ? '#ff6b6b' : '#ffc04d';

  g.fillStyle = '#060202';
  g.fillRect(0, 0, w, h);

  // ── 1. Top bar: hazard stripes + 非常事態 EMERGENCY CONDITION RED ──
  const topH = h * 0.16;
  g.fillStyle = '#180202';
  g.fillRect(0, 0, w, topH);

  // hazard stripes left/right
  for (const x0 of [0, w - w * 0.14]) {
    g.save();
    g.beginPath(); g.rect(x0, 0, w * 0.14, topH); g.clip();
    const pulse = 0.55 + 0.45 * Math.sin(t * 6);
    for (let i = -topH; i < w * 0.14 + topH; i += 26) {
      g.fillStyle = (i / 26) % 2 === 0
        ? `rgba(255, 210, 0, ${0.55 + pulse * 0.35})`
        : `rgba(20, 0, 0, ${0.9})`;
      g.beginPath();
      g.moveTo(x0 + i, 0);
      g.lineTo(x0 + i + 13, 0);
      g.lineTo(x0 + i + 13 - topH * 0.6, topH);
      g.lineTo(x0 + i - topH * 0.6, topH);
      g.closePath(); g.fill();
    }
    g.restore();
  }

  // center warning banner
  const bw = w * 0.46, bh = topH * 0.72;
  const bx = w / 2 - bw / 2, by = topH * 0.12;
  g.fillStyle = '#a00808';
  g.fillRect(bx, by, bw, bh);
  g.strokeStyle = accentBright; g.lineWidth = 3;
  g.strokeRect(bx, by, bw, bh);

  g.fillStyle = '#fff0f0';
  g.textAlign = 'center';
  g.font = 'bold ' + Math.round(bh * 0.44) + 'px ui-monospace,SFMono-Regular,Menlo,monospace';
  g.fillText(isRed ? '非常事態' : '警戒態勢', w / 2, by + bh * 0.52);
  g.font = 'bold ' + Math.round(bh * 0.24) + 'px ui-monospace,SFMono-Regular,Menlo,monospace';
  g.fillText('EMERGENCY · ' + cachedPlan.mode, w / 2, by + bh * 0.86);
  g.textAlign = 'left';

  // ── 2. Left column: 7-seg digital clock + status strips ──
  const clockX = w * 0.03, clockY = topH + h * 0.04;
  const clockW = w * 0.44, clockH = h * 0.17;

  g.fillStyle = '#0d0303';
  g.strokeStyle = accent; g.lineWidth = 2.5;
  g.fillRect(clockX, clockY, clockW, clockH);
  g.strokeRect(clockX, clockY, clockW, clockH);

  // digital time driven by audio rms + time
  const secs = Math.floor(t * (1 + rms * 2.5));
  const hh = String(Math.floor(secs / 3600) % 100).padStart(2, '0');
  const mm = String(Math.floor(secs / 60) % 60).padStart(2, '0');
  const ss = String(secs % 60).padStart(2, '0');
  const timeStr = `${hh}:${mm}:${ss}`;

  g.fillStyle = accentBright;
  g.shadowColor = accent; g.shadowBlur = 16 + rms * 22 * react;
  g.font = 'bold ' + Math.round(clockH * 0.58) + 'px ui-monospace,SFMono-Regular,Menlo,monospace';
  g.textAlign = 'center';
  g.fillText(timeStr, clockX + clockW * 0.44, clockY + clockH * 0.65);
  g.shadowBlur = 0;
  g.textAlign = 'left';

  // small status boxes under clock
  const statY = clockY + clockH + 12;
  const statW = clockW / 3 - 8;
  ['STOP', 'SLOW', 'NORMAL', 'RACING'].slice(0, 3).forEach((label, i) => {
    const sx = clockX + i * (statW + 10);
    const active = i === Math.min(2, Math.floor(rms * 4 * react));
    g.fillStyle = active ? accent : '#1a0606';
    g.fillRect(sx, statY, statW, 26);
    g.strokeStyle = accentBright; g.lineWidth = 1.5;
    g.strokeRect(sx, statY, statW, 26);
    g.fillStyle = active ? '#000' : accentBright;
    g.font = 'bold 13px ui-monospace,monospace';
    g.fillText(label, sx + statW / 2 - 18, statY + 18);
  });

  // ── 3. Right-top: PSYCHOGRAPHIC DISPLAY (tangled line graph) ──
  const psyX = w * 0.50, psyY = topH + h * 0.04;
  const psyW = w * 0.46, psyH = h * 0.22;

  g.fillStyle = '#080202';
  g.strokeStyle = accent; g.lineWidth = 2;
  g.fillRect(psyX, psyY, psyW, psyH);
  g.strokeRect(psyX, psyY, psyW, psyH);

  g.fillStyle = accentBright;
  g.font = 'bold 12px ui-monospace,monospace';
  g.fillText('PSYCHOGRAPHIC DISPLAY', psyX + 10, psyY + 18);
  g.fillText('S.A LANGLEY : EVA-02 PILOT', psyX + 10, psyY + 32);

  // tangled audio-driven line graph
  g.save();
  g.beginPath();
  g.rect(psyX + 6, psyY + 38, psyW - 12, psyH - 44);
  g.clip();
  g.strokeStyle = '#ffcf40'; g.lineWidth = 1.2;
  const bins = 48;
  for (let l = 0; l < 6; l++) {
    g.beginPath();
    for (let i = 0; i <= bins; i++) {
      const f = i / bins;
      const e = analysis ? analysis.bins[Math.floor(f * 200)] : 0.2;
      const x = psyX + 10 + f * (psyW - 20);
      const baseY = psyY + 44 + (l / 6) * (psyH - 60);
      const y = baseY + Math.sin(f * 25 + t * 4 + l * 1.4) * (10 + e * 42 * react) + (e - 0.2) * 30;
      i === 0 ? g.moveTo(x, y) : g.lineTo(x, y);
    }
    g.stroke();
  }
  g.restore();

  // ── 4. Middle-left: MAGI sub-system panel (blue/cyan polygons) ──
  const magiY = topH + h * 0.30;
  const magiH = h * 0.24;
  const magiW = w * 0.46;

  g.fillStyle = '#080a10';
  g.strokeStyle = accent; g.lineWidth = 2;
  g.fillRect(w * 0.03, magiY, magiW, magiH);
  g.strokeRect(w * 0.03, magiY, magiW, magiH);

  // blue sub-system blocks
  const subW = magiW * 0.29, subH = magiH * 0.52;
  const subCoords = [
    [w * 0.03 + magiW * 0.03, magiY + magiH * 0.36],
    [w * 0.03 + magiW * 0.36, magiY + magiH * 0.10],
    [w * 0.03 + magiW * 0.68, magiY + magiH * 0.36],
  ];
  subCoords.forEach(([sx, sy], i) => {
    const e = analysis ? analysis.bins[i * 60 + 20] : 0.25;
    g.fillStyle = `hsl(${198 + e * 20}, 78%, ${46 + e * 24}%)`;
    g.fillRect(sx, sy, subW, subH);
    g.fillStyle = '#04101c';
    g.font = 'bold 15px ui-monospace,monospace';
    g.fillText(cachedPlan.subLabels[i], sx + 10, sy + subH * 0.58);
  });
  g.fillStyle = accentBright;
  g.font = 'bold 16px ui-monospace,monospace';
  g.fillText('MAGI', w * 0.03 + magiW * 0.5 - 22, magiY + magiH * 0.88);

  // ── 5. Middle-right: MENTAL TOXICITY LEVEL bars ──
  const toxX = w * 0.50, toxY = magiY;
  const toxW = w * 0.46, toxH = magiH;

  g.fillStyle = '#080202';
  g.strokeStyle = accent; g.lineWidth = 2;
  g.fillRect(toxX, toxY, toxW, toxH);
  g.strokeRect(toxX, toxY, toxW, toxH);

  g.fillStyle = accentBright;
  g.font = 'bold 13px ui-monospace,monospace';
  g.fillText('MENTAL TOXICITY LEVEL', toxX + 10, toxY + 20);
  g.fillText('E.C.L PURITY: 99.9999%', toxX + toxW - 185, toxY + 20);

  // 3 horizontal segmented bar rows (00 / 01 / 02)
  for (let row = 0; row < 3; row++) {
    const ry = toxY + 38 + row * ((toxH - 44) / 3);
    g.fillStyle = accent;
    g.font = 'bold 16px ui-monospace,monospace';
    g.fillText('0' + row, toxX + 10, ry + 14);

    const segs = 22;
    const segW = (toxW - 70) / segs - 3;
    const e = analysis
      ? analysis.bins[Math.floor(((row + 1) / 3) * 180)]
      : 0.25;
    const activeCount = Math.round(segs * Math.min(1, 0.25 + e * 1.2 * react));

    for (let s = 0; s < segs; s++) {
      const sx = toxX + 48 + s * (segW + 3);
      const active = s < activeCount;
      g.fillStyle = active
        ? (s > segs * 0.75 ? '#ff1e1e' : (s > segs * 0.45 ? '#ff8a00' : '#3b82f6'))
        : '#141a26';
      g.fillRect(sx, ry, segW, 18);
    }
  }

  // ── 6. Bottom half: Hexagonal A.T. Field / MAGI honeycomb cells ──
  const gridTop = h * 0.57;
  const gridH = h * 0.39;
  const cellR = Math.min((w * 0.94) / (cachedPlan.hexCols * 1.75), gridH / (cachedPlan.hexRows * 1.55));

  for (const hx of cachedPlan.hexes) {
    const e = analysis ? analysis.bins[hx.freqBin] : 0.2;
    const cx = w * 0.03 + (hx.c + hx.offset) * (cellR * 1.75) + cellR;
    const cy = gridTop + hx.r * (cellR * 1.52) + cellR * 0.9;
    const pulse = 0.5 + 0.5 * Math.sin(t * 4 + hx.phase);

    g.save();
    drawHex(g, cx, cy, cellR * (0.88 + e * 0.12 * react));
    g.fillStyle = e > 0.28
      ? `rgba(255, ${Math.floor(30 + pulse * 60)}, 20, ${0.55 + e * 0.45})`
      : 'rgba(90, 10, 10, 0.35)';
    g.fill();
    g.strokeStyle = accentBright; g.lineWidth = 1.8;
    g.stroke();

    // inner triangle / code mark on bright cells
    if (e > 0.35) {
      g.fillStyle = '#fff0f0';
      g.beginPath();
      g.arc(cx, cy, cellR * 0.22, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
  }

  // ── 7. Center security ERROR / FINAL GATE overlay ──
  const ovW = w * 0.40, ovH = h * 0.14;
  const ovX = w / 2 - ovW / 2, ovY = h * 0.61;
  g.fillStyle = 'rgba(8, 0, 0, 0.88)';
  g.strokeStyle = accent; g.lineWidth = 3;
  g.fillRect(ovX, ovY, ovW, ovH);
  g.strokeRect(ovX, ovY, ovW, ovH);

  g.fillStyle = accentBright;
  g.textAlign = 'center';
  g.font = 'bold ' + Math.round(ovH * 0.34) + 'px ui-monospace,SFMono-Regular,Menlo,monospace';
  g.fillText(high > 0.42 ? 'ERROR' : 'STANDBY', w / 2, ovY + ovH * 0.48);
  g.font = 'bold ' + Math.round(ovH * 0.20) + 'px ui-monospace,monospace';
  g.fillText('FINAL GATE / ' + (high > 0.42 ? 'LOCKED' : 'ACTIVE'), w / 2, ovY + ovH * 0.78);
  g.textAlign = 'left';

  // CRT scanlines + red flash
  g.fillStyle = 'rgba(0,0,0,0.22)';
  for (let y = 0; y < h; y += 3) g.fillRect(0, y, w, 1);

  if (high > 0.42 || rms > 0.28 || (lane.snare || 0) > 0.35) {
    g.fillStyle = `rgba(255, 20, 20, ${Math.min(0.18, rms * 0.4)})`;
    g.fillRect(0, 0, w, h);
  }
}