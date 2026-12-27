// src/visualizers/psychofuturist.js
// Psychedelic cyber-organic mandala collage: pulsing central eye/sun hub,
// circuit-pillar columns, dark tendrils, speckled veins, scanlined figure column.
// Inspired by @psychofuturist_.

const PATCH_COLORS = [
  '#ff1e2d', '#0aa8ff', '#00ff77', '#ff8a00',
  '#d400ff', '#ffea00', '#00f0ff', '#ff0080',
  '#6b00ff', '#3aff00', '#ffffff', '#1a1a3a',
];

function drawCircuitPillar(g, cx, y0, y1, width, t, analysis, react) {
  const cells = 10;
  const cellH = (y1 - y0) / cells;
  for (let i = 0; i < cells; i++) {
    const y = y0 + i * cellH;
    const e = analysis ? analysis.bins[(i * 14) % 256] : 0.25;
    const c1 = PATCH_COLORS[(i * 2) % PATCH_COLORS.length];
    const c2 = PATCH_COLORS[(i * 2 + 3) % PATCH_COLORS.length];

    // nested square frame
    const pad = width * 0.1;
    g.fillStyle = c1;
    g.fillRect(cx - width / 2 + pad, y + pad, width - pad * 2, cellH - pad * 2);

    g.fillStyle = c2;
    g.fillRect(cx - width * 0.3, y + cellH * 0.22, width * 0.6, cellH * 0.56);

    // inner crosshair / stripe
    g.fillStyle = '#0a0a18';
    g.fillRect(cx - width * 0.08, y + cellH * 0.2, width * 0.16, cellH * 0.6);
    g.fillRect(cx - width * 0.3, y + cellH * 0.42, width * 0.6, cellH * 0.16);

    // pulse glow
    if (e > 0.35) {
      g.strokeStyle = '#ffffff';
      g.lineWidth = 2;
      g.strokeRect(cx - width / 2 + pad, y + pad, width - pad * 2, cellH - pad * 2);
    }
  }
}

function drawMandalaHub(g, cx, cy, radius, t, analysis, analysisState, react) {
  const rms = analysis ? analysis.rms : 0.15;
  const low = analysis ? analysis.low : 0.2;
  const high = analysis ? analysis.high : 0.2;
  const lane = analysisState ? analysisState.laneHits : {};

  // Spiky radial crown (filaments)
  const spikes = 72;
  for (let i = 0; i < spikes; i++) {
    const a = (i / spikes) * Math.PI * 2 + t * 0.15;
    const e = analysis ? analysis.bins[Math.floor((i / spikes) * 200)] : 0.2;
    const len = radius * (1.15 + 0.35 * Math.sin(i * 4.5 + t * 3) + e * 0.55 * react);
    const r0 = radius * 0.95;

    g.strokeStyle = i % 3 === 0 ? '#ffffff' : (i % 3 === 1 ? '#c8b070' : '#604828');
    g.lineWidth = 2 + e * 2;
    g.beginPath();
    g.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
    g.lineTo(cx + Math.cos(a) * len, cy + Math.sin(a) * len);
    g.stroke();
  }

  // Dark thorny outer ring
  g.strokeStyle = '#15120e';
  g.lineWidth = 20;
  g.beginPath();
  g.arc(cx, cy, radius * 0.95, 0, Math.PI * 2);
  g.stroke();

  g.strokeStyle = '#c8a858';
  g.lineWidth = 3;
  g.beginPath();
  g.arc(cx, cy, radius * 0.95, 0, Math.PI * 2);
  g.stroke();

  // Inner colorful patch mosaic disc
  g.save();
  g.beginPath();
  g.arc(cx, cy, radius * 0.9, 0, Math.PI * 2);
  g.clip();

  // dark base
  g.fillStyle = '#0a0a20';
  g.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);

  // vertical + horizontal color blocks inside the disc
  const blocks = 28;
  for (let i = 0; i < blocks; i++) {
    const bx = cx - radius + (i / blocks) * radius * 2;
    const e = analysis ? analysis.bins[(i * 7) % 256] : 0.25;
    const bw = (radius * 2 / blocks) * (0.7 + 0.5 * Math.sin(i * 1.3 + t * 2));
    const col = PATCH_COLORS[(i + Math.floor(t * 0.8)) % PATCH_COLORS.length];

    g.fillStyle = col;
    g.globalAlpha = 0.55 + e * 0.45;
    g.fillRect(bx, cy - radius * (0.4 + e * 0.6), bw, radius * 1.6);
  }
  g.globalAlpha = 1;

  // sub-patch layer (nested rectangles)
  for (let i = 0; i < 16; i++) {
    const e = analysis ? analysis.bins[(i * 16 + 40) % 256] : 0.2;
    const px = cx + Math.cos(i * 2.3 + t) * radius * 0.5 * (0.4 + e);
    const py = cy + Math.sin(i * 1.7 + t * 0.7) * radius * 0.45 * (0.4 + e);
    const sz = radius * 0.18 * (0.6 + 0.4 * Math.sin(i + t * 3));
    g.fillStyle = PATCH_COLORS[(i * 3 + 1) % PATCH_COLORS.length];
    g.fillRect(px - sz / 2, py - sz / 2, sz, sz * 0.8);
    g.strokeStyle = '#000';
    g.lineWidth = 2;
    g.strokeRect(px - sz / 2, py - sz / 2, sz, sz * 0.8);
  }

  // Dark center eye / starburst with gold claws
  g.fillStyle = '#120e0c';
  g.beginPath();
  g.arc(cx, cy, radius * 0.42, 0, Math.PI * 2);
  g.fill();

  // 6 golden iris petals / claws
  const petals = 6;
  for (let i = 0; i < petals; i++) {
    const a = (i / petals) * Math.PI * 2 + t * 0.5;
    g.save();
    g.translate(cx, cy);
    g.rotate(a);
    g.fillStyle = '#d8b868';
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(radius * 0.34, -radius * 0.1);
    g.lineTo(radius * 0.42, 0);
    g.lineTo(radius * 0.34, radius * 0.1);
    g.closePath();
    g.fill();
    g.restore();
  }

  // bright center core
  const coreR = radius * (0.1 + rms * 0.2 * react);
  g.fillStyle = high > 0.4 ? '#ffffff' : '#ffe9a0';
  g.beginPath();
  g.arc(cx, cy, coreR, 0, Math.PI * 2);
  g.fill();

  g.restore();
}

export default function psychofuturist({ g, w, h, t, analysis, analysisState, state }) {
  const react = state.reactivity / 0.75;
  const low = analysis ? analysis.low : 0.2;
  const mid = analysis ? analysis.mid : 0.2;
  const high = analysis ? analysis.high : 0.2;
  const rms = analysis ? analysis.rms : 0.15;

  // 1. Deep dark backdrop with subtle cosmic dust
  g.fillStyle = '#060712';
  g.fillRect(0, 0, w, h);

  // scattered faint stars
  for (let i = 0; i < 80; i++) {
    const px = ((i * 137.5) % w);
    const py = ((i * 297.3 + t * 8) % h);
    const a = 0.15 + 0.35 * Math.abs(Math.sin(i * 2.1 + t * 2));
    g.fillStyle = `rgba(255,255,255,${a * (0.4 + rms)})`;
    g.fillRect(px, py, 2, 2);
  }

  // 2. Dark root-like tendrils crossing the composition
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

  // 3. Speckled acid-green vein ribbons (left & right of main hub)
  for (let side = 0; side < 2; side++) {
    const baseX = side === 0 ? w * 0.26 : w * 0.78;
    for (let seg = 0; seg < 40; seg++) {
      const p = seg / 40;
      const y = h * (0.06 + p * 0.82);
      const x = baseX + Math.sin(p * 10 + side * 2 + t * 1.5) * w * 0.06;
      const e = analysis ? analysis.bins[(seg * 6 + side * 40) % 256] : 0.2;
      const sz = 6 + e * 14 * react;

      g.fillStyle = e > 0.25 ? '#7fff2a' : '#1c5210';
      g.fillRect(x - sz / 2, y - sz / 2, sz, sz * 0.8);

      // tiny speckles
      g.fillStyle = '#e6ff70';
      g.fillRect(x - 1, y - 1, 3, 3);
    }
  }

  // 4. Central mandala / eye hub (upper center)
  drawMandalaHub(g, w * 0.50, h * 0.26, w * 0.19, t, analysis, analysisState, react);

  // 5. Circuit-pillar columns (left-center and right-center)
  drawCircuitPillar(g, w * 0.48, h * 0.48, h * 0.86, w * 0.11, t, analysis, react);
  drawCircuitPillar(g, w * 0.80, h * 0.16, h * 0.42, w * 0.08, t, analysis, react);
  drawCircuitPillar(g, w * 0.13, h * 0.16, h * 0.42, w * 0.08, t, analysis, react);

  // 6. Secondary smaller concentric ring hub (left middle)
  const r2 = w * 0.10;
  const cx2 = w * 0.25, cy2 = h * 0.50;
  g.fillStyle = '#120e0c';
  g.beginPath(); g.arc(cx2, cy2, r2, 0, Math.PI * 2); g.fill();

  g.strokeStyle = '#d8b868';
  g.lineWidth = 4;
  g.beginPath(); g.arc(cx2, cy2, r2 * 0.95, 0, Math.PI * 2); g.stroke();

  const rays2 = 40;
  for (let i = 0; i < rays2; i++) {
    const a = (i / rays2) * Math.PI * 2 + t * 0.3;
    g.strokeStyle = i % 2 === 0 ? '#c8a858' : '#5a4a28';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(cx2 + Math.cos(a) * r2 * 0.6, cy2 + Math.sin(a) * r2 * 0.6);
    g.lineTo(cx2 + Math.cos(a) * r2 * 0.95, cy2 + Math.sin(a) * r2 * 0.95);
    g.stroke();
  }

  // colorful center blocks inside ring 2
  g.save();
  g.beginPath(); g.arc(cx2, cy2, r2 * 0.58, 0, Math.PI * 2); g.clip();
  g.fillStyle = '#0a0a20'; g.fillRect(cx2 - r2, cy2 - r2, r2 * 2, r2 * 2);
  for (let i = 0; i < 8; i++) {
    const e = analysis ? analysis.bins[(i * 20 + 90) % 256] : 0.2;
    g.fillStyle = PATCH_COLORS[(i + 4) % PATCH_COLORS.length];
    g.globalAlpha = 0.6 + e * 0.4;
    g.fillRect(cx2 - r2 * 0.5 + (i % 3) * r2 * 0.35, cy2 - r2 * 0.5 + Math.floor(i / 3) * r2 * 0.32, r2 * 0.3, r2 * 0.26);
  }
  g.globalAlpha = 1;
  g.restore();

  // 7. Right-hand scanlined figure column (the tall striped mass)
  const figX = w * 0.66, figY = h * 0.56, figW = w * 0.20, figH = h * 0.32;
  g.save();
  g.beginPath();
  if (g.roundRect) g.roundRect(figX, figY, figW, figH, 60);
  else g.rect(figX, figY, figW, figH);
  g.clip();

  g.fillStyle = '#101030';
  g.fillRect(figX, figY, figW, figH);

  // horizontal scanline strips with color pulses
  const strips = 44;
  for (let s = 0; s < strips; s++) {
    const e = analysis ? analysis.bins[(s * 5 + 60) % 256] : 0.25;
    const sy = figY + (s / strips) * figH;
    const hue = (s * 7 + t * 80) % 360;
    g.fillStyle = `hsla(${hue}, 95%, ${42 + e * 30}%, ${0.45 + e * 0.5})`;
    g.fillRect(figX, sy, figW, (figH / strips) * 0.82);
  }

  // dark circular "eye" spots inside the figure column
  const spots = [
    { x: figX + figW * 0.30, y: figY + figH * 0.30, r: figW * 0.10 },
    { x: figX + figW * 0.50, y: figY + figH * 0.58, r: figW * 0.08 },
    { x: figX + figW * 0.62, y: figY + figH * 0.78, r: figW * 0.12 },
  ];
  for (const sp of spots) {
    g.fillStyle = '#0a0a10';
    g.beginPath(); g.arc(sp.x, sp.y, sp.r, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#ff9a00';
    g.lineWidth = 3;
    g.beginPath(); g.arc(sp.x, sp.y, sp.r, 0, Math.PI * 2); g.stroke();
    g.fillStyle = '#ffffff';
    g.beginPath(); g.arc(sp.x, sp.y, sp.r * (0.25 + rms * 0.3), 0, Math.PI * 2); g.fill();
  }
  g.restore();

  // 8. Small scattered diamonds / circuit nodes (left & bottom)
  for (let i = 0; i < 24; i++) {
    const px = ((i * 97) % w) * 0.9 + w * 0.05;
    const py = h * 0.7 + ((i * 53) % (h * 0.25));
    const sz = 10 + (analysis ? analysis.bins[(i * 11) % 256] * 18 * react : 6);
    g.save();
    g.translate(px, py);
    g.rotate(Math.PI / 4 + Math.sin(t * 2 + i) * 0.3);
    g.strokeStyle = '#00f0ff';
    g.lineWidth = 2;
    g.strokeRect(-sz / 2, -sz / 2, sz, sz);
    g.fillStyle = PATCH_COLORS[i % PATCH_COLORS.length];
    g.globalAlpha = 0.65;
    g.fillRect(-sz / 4, -sz / 4, sz / 2, sz / 2);
    g.restore();
  }

  // 9. Chromatic scanlines + subtle bloom overlay
  g.fillStyle = 'rgba(0,0,0,0.14)';
  for (let y = 0; y < h; y += 3) g.fillRect(0, y, w, 1);

  if (high > 0.45 || rms > 0.3) {
    g.fillStyle = `rgba(255,255,255,${Math.min(0.18, rms * 0.35)})`;
    g.fillRect(0, 0, w, h);
  }
}