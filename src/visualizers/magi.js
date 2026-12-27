// src/visualizers/magi.js
// Evangelion MAGI-01 "DANANG TYPE-B DEFENSE SCREEN" visualizer.
// Faithful to reference: left/right dense cyan/green telemetry packet columns,
// concentric green radar rings, rotated hot-orange hexagonal defense screen
// subdivided into 6 wedges labeled MELCHIOR 1 / BALTHASAR 2 / CASPER 3,
// central MAGI 01 box, bottom green segmented arc meter, four orange-bordered
// corner HUD boxes with live counters. All data elements react to audio.

import { makeSeed, makeRng, pick } from './seed-utils.js';

let cachedSeed = 0, cachedRandomness = -1, cachedSalt = 0;
let cachedPlan = null;

const DEF_TYPES = ['TYPE-A', 'TYPE-B', 'TYPE-C', 'TYPE-D', 'TYPE-Ω', 'TYPE-Σ'];
const SUB_SYSTEMS = ['MELCHIOR 1', 'BALTHASAR 2', 'CASPER 3'];

function buildPlan(rng, w, h, randomness) {
  const defType = pick(rng, DEF_TYPES);
  const shieldNo = String(600 + Math.floor(rng() * 400)).padStart(3, '0');
  const rotationDir = rng() > 0.5 ? 1 : -1;
  const rotationSpeed = (0.08 + rng() * 0.20) * rotationDir;
  const collapseStart = Math.floor(180000 + rng() * 90000);

  const packetCountPerSide = 20 + Math.floor(randomness * 8);
  const packets = [];
  for (let side = 0; side < 2; side++) {
    for (let i = 0; i < packetCountPerSide; i++) {
      packets.push({
        side,
        yFrac: 0.05 + (i / packetCountPerSide) * 0.9,
        dashes: Array.from({ length: 3 + Math.floor(rng() * 3) }, () => ({
          len: 10 + Math.floor(rng() * 40),
          gap: 4 + Math.floor(rng() * 8),
          filled: rng() > 0.35,
        })),
        freqBin: Math.floor(rng() * 256),
      });
    }
  }

  const meterBands = 2;
  const meterRaysPerBand = 26 + Math.floor(rng() * 10);

  const wedgeLabels = [];
  for (let i = 0; i < 6; i++) wedgeLabels.push(SUB_SYSTEMS[i % 3]);
  if (randomness > 0.4) {
    const a = Math.floor(rng() * 6);
    const b = Math.floor(rng() * 6);
    [wedgeLabels[a], wedgeLabels[b]] = [wedgeLabels[b], wedgeLabels[a]];
  }

  return {
    defType, shieldNo, rotationDir, rotationSpeed, collapseStart,
    packets, wedgeLabels, meterBands, meterRaysPerBand,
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
  const high = analysis ? analysis.high : 0.2;

  const cx = w / 2, cy = h / 2;

  g.fillStyle = '#040a06';
  g.fillRect(0, 0, w, h);

  // 1. Concentric faint green radar rings
  const baseR = Math.min(w, h) * 0.20;
  for (let i = 1; i <= 8; i++) {
    const f = i / 8;
    g.strokeStyle = `rgba(45, 165, 105, ${0.10 + (1 - f) * 0.28})`;
    g.lineWidth = 1.4;
    g.beginPath();
    g.arc(cx, cy, baseR * (0.55 + f * 1.4) + low * 8 * react * (i % 2 ? 1 : -1), 0, Math.PI * 2);
    g.stroke();
  }

  // 2. Left & right telemetry packet columns
  const sideX = [w * 0.03, w - w * 0.03 - w * 0.19];
  const sideW = w * 0.19;
  const sideTop = h * 0.05, sideBot = h * 0.95;

  for (let s = 0; s < 2; s++) {
    g.strokeStyle = 'rgba(45, 165, 105, 0.28)';
    g.lineWidth = 1;
    g.strokeRect(sideX[s], sideTop, sideW, sideBot - sideTop);
  }

  for (const x of [w * 0.025, w - w * 0.025]) {
    g.fillStyle = 'rgba(45, 165, 105, 0.35)';
    for (let y = sideTop; y < sideBot; y += 10) g.fillRect(x, y, 2, 6);
  }

  for (const pk of cachedPlan.packets) {
    const e = analysis ? analysis.bins[pk.freqBin] : 0.2;
    const y = sideTop + pk.yFrac * (sideBot - sideTop);
    const x0 = sideX[pk.side] + 14;
    let x = x0;
    const bright = e > 0.35;
    g.fillStyle = bright ? '#d8ffe9' : '#4ec987';
    for (const d of pk.dashes) {
      g.fillRect(x, y, d.len, (d.filled || bright) ? 5 : 3);
      x += d.len + d.gap;
      if (x > x0 + sideW - 40) break;
    }
  }

  // 3. Horizontal circuit traces into hex
  g.strokeStyle = 'rgba(78, 201, 135, 0.75)';
  g.lineWidth = 2;
  for (const dir of [-1, 1]) {
    const y = cy;
    const xOuter = dir < 0 ? sideX[0] + sideW : sideX[1];
    const xInner = cx + dir * baseR * 1.35;
    g.beginPath(); g.moveTo(xOuter, y); g.lineTo(xInner, y); g.stroke();
    for (const dy of [-28, 28]) {
      g.beginPath();
      g.moveTo(xOuter, y + dy);
      g.lineTo(xInner + dir * 20, y + dy);
      g.lineTo(xInner + dir * 20, y);
      g.stroke();
    }
  }

  // 4. Central rotated hexagonal defense screen
  const hexR = Math.min(w, h) * 0.30 + rms * 18 * react;
  g.save();
  g.translate(cx, cy);
  g.rotate(t * cachedPlan.rotationSpeed);

  g.shadowColor = '#ff5a1a';
  g.shadowBlur = 14 + high * 18 * react;
  g.strokeStyle = '#ff5a1a';
  g.lineWidth = 3.2;

  const drawHex = (radius, sy = 0.9) => {
    g.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const px = Math.cos(a) * radius;
      const py = Math.sin(a) * radius * sy;
      i === 0 ? g.moveTo(px, py) : g.lineTo(px, py);
    }
    g.closePath(); g.stroke();
  };
  drawHex(hexR);
  g.lineWidth = 1.6; drawHex(hexR * 0.92);

  const innerR = hexR * 0.22, outerR = hexR * 0.90;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    g.strokeStyle = '#ff7a35'; g.lineWidth = 1.8;
    g.beginPath();
    g.moveTo(Math.cos(a) * innerR, Math.sin(a) * innerR * 0.9);
    g.lineTo(Math.cos(a) * outerR, Math.sin(a) * outerR * 0.9);
    g.stroke();

    const midA = a + Math.PI / 6;
    g.beginPath();
    g.moveTo(Math.cos(midA) * innerR * 0.9, Math.sin(midA) * innerR * 0.9 * 0.9);
    g.lineTo(Math.cos(midA) * outerR * 0.65, Math.sin(midA) * outerR * 0.65 * 0.9);
    g.stroke();
  }

  g.fillStyle = '#ffb070';
  g.font = 'bold ' + Math.round(w * 0.0115) + 'px ui-monospace,SFMono-Regular,Menlo,monospace';
  g.textAlign = 'center';
  for (let i = 0; i < 6; i++) {
    const midA = (i / 6) * Math.PI * 2 + Math.PI / 6;
    const rLbl = hexR * 0.58;
    g.save();
    g.translate(Math.cos(midA) * rLbl, Math.sin(midA) * rLbl * 0.9);
    g.rotate(midA + Math.PI / 2);
    g.fillText(cachedPlan.wedgeLabels[i], 0, 0);
    g.restore();
  }

  g.shadowBlur = 0;
  const boxW = hexR * 0.44, boxH = hexR * 0.26;
  g.fillStyle = 'rgba(20, 8, 4, 0.86)';
  g.strokeStyle = '#ff8844'; g.lineWidth = 2.4;
  g.fillRect(-boxW / 2, -boxH / 2, boxW, boxH);
  g.strokeRect(-boxW / 2, -boxH / 2, boxW, boxH);
  g.fillStyle = '#ffb070';
  g.font = 'bold ' + Math.round(w * 0.015) + 'px ui-monospace,SFMono-Regular,Menlo,monospace';
  g.fillText('MAGI', 0, -boxH * 0.12);
  g.font = 'bold ' + Math.round(w * 0.017) + 'px ui-monospace,SFMono-Regular,Menlo,monospace';
  g.fillText('01', 0, boxH * 0.32);
  g.restore();

  // 5. Bottom green arc meter
  const meterR = Math.min(w, h) * 0.40;
  for (let b = 0; b < cachedPlan.meterBands; b++) {
    const rr = meterR + b * 18;
    const startA = Math.PI * 0.20, endA = Math.PI * 0.80;
    for (let i = 0; i < cachedPlan.meterRaysPerBand; i++) {
      const f = i / cachedPlan.meterRaysPerBand;
      const a = startA + (endA - startA) * f;
      const e = analysis ? analysis.bins[Math.floor(f * 200)] : 0.2;
      const rr2 = rr + e * 8 * react;
      g.strokeStyle = e > 0.35 ? '#a8ffcc' : '#2f9e69';
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(cx + Math.cos(a) * (rr - 5), cy + Math.sin(a) * (rr - 5));
      g.lineTo(cx + Math.cos(a) * rr2, cy + Math.sin(a) * rr2);
      g.stroke();
    }
  }

  // 6. Corner HUD boxes
  function drawHudBox(x, y, bw, bh, header, footer, bigNum, alignRight) {
    g.fillStyle = 'rgba(8, 4, 2, 0.94)';
    g.fillRect(x, y, bw, bh);
    g.strokeStyle = '#ff8024'; g.lineWidth = 3;
    g.strokeRect(x, y, bw, bh);
    g.fillStyle = '#ff8024';
    g.fillRect(x - 7, y + 6, 5, bh - 12);
    g.fillRect(x + bw + 2, y + 6, 5, bh - 12);

    const tx = alignRight ? x + bw - 12 : x + 12;
    g.textAlign = alignRight ? 'right' : 'left';
    g.fillStyle = '#ff5a2a';
    g.font = 'bold ' + Math.round(bh * 0.26) + 'px ui-monospace,SFMono-Regular,Menlo,monospace';
    g.fillText(header, tx, y + bh * 0.42);

    if (bigNum) {
      g.fillStyle = '#ffb648';
      g.font = 'bold ' + Math.round(bh * 0.46) + 'px ui-monospace,SFMono-Regular,Menlo,monospace';
      g.fillText(bigNum, tx, y + bh * 0.86);
    } else {
      g.fillStyle = '#ffa050';
      g.font = 'bold ' + Math.round(bh * 0.27) + 'px ui-monospace,SFMono-Regular,Menlo,monospace';
      g.fillText(footer, tx, y + bh * 0.80);
    }
    g.textAlign = 'left';
  }

  const hbW = w * 0.27, hbH = h * 0.10;
  const padX = w * 0.015, padY = h * 0.02;

  drawHudBox(padX, padY, hbW, hbH,
    `DANANG ${cachedPlan.defType} DEFENSE SCREEN`,
    'on MAGI-01 ORIGINAL', null, false);

  const collapseSec = Math.max(1, Math.floor(cachedPlan.collapseStart - t * 30));
  drawHudBox(w - hbW - padX, padY, hbW, hbH,
    'TIME REMAINING TO COLLAPSE', null,
    collapseSec.toLocaleString('en-US') + ' sec.', true);

  drawHudBox(padX, h - hbH - padY, hbW, hbH,
    `PROTECT NO. ${cachedPlan.shieldNo}`,
    'on MAGI-01 ORIGINAL', null, false);

  const sinceSec = Math.floor(7 + t * 2.4 * (1 + react * 0.4));
  drawHudBox(w - hbW - padX, h - hbH - padY, hbW, hbH,
    'TIME SINCE SCREEN RAISED', null,
    String(sinceSec).padStart(7, '0') + ' sec.', true);

  // 7. CRT scanlines + flash
  g.fillStyle = 'rgba(0,0,0,0.20)';
  for (let y = 0; y < h; y += 3) g.fillRect(0, y, w, 1);

  if (high > 0.45 || rms > 0.28) {
    g.fillStyle = `rgba(255, 90, 40, ${Math.min(0.14, rms * 0.3)})`;
    g.fillRect(0, 0, w, h);
  }
}