// src/visualizers/algeventual.js
// High-contrast black & white technical glyph / schematic matrix
// inspired by @algeventual. Pure white linework on pure black.

export default function algeventual({ g, w, h, t, analysis, analysisState, state }) {
  const react = state.reactivity / 0.75;
  const low = analysis ? analysis.low : 0.15;
  const mid = analysis ? analysis.mid : 0.15;
  const high = analysis ? analysis.high : 0.15;
  const rms = analysis ? analysis.rms : 0.12;
  const lane = analysisState ? analysisState.laneHits : {};
  const detail = state.detail;

  // Pure black background
  g.fillStyle = '#000000';
  g.fillRect(0, 0, w, h);

  const white = '#ffffff';
  const dim = '#777777';

  // Helper: draw segmented concentric dial
  function drawDial(cx, cy, radius, segments, activeRatio, innerHoles = 1) {
    g.save();
    g.translate(cx, cy);

    // outer ring segments
    for (let i = 0; i < segments; i++) {
      const a0 = (i / segments) * Math.PI * 2;
      const a1 = ((i + 0.72) / segments) * Math.PI * 2;
      const active = i / segments < activeRatio;

      g.beginPath();
      g.arc(0, 0, radius, a0, a1);
      g.arc(0, 0, radius * 0.72, a1, a0, true);
      g.closePath();
      g.fillStyle = active ? white : '#222';
      g.fill();
    }

    // tick marks around
    for (let i = 0; i < segments * 2; i++) {
      const a = (i / (segments * 2)) * Math.PI * 2 + t * 0.15;
      const r0 = radius * 1.1;
      const r1 = radius * (1.24 + (i % 3 === 0 ? 0.08 : 0.03));
      g.strokeStyle = i % 4 === 0 ? white : dim;
      g.lineWidth = 1.2;
      g.beginPath();
      g.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
      g.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
      g.stroke();
    }

    // center eye
    g.fillStyle = '#000';
    g.beginPath();
    g.arc(0, 0, radius * 0.42, 0, Math.PI * 2);
    g.fill();

    g.strokeStyle = white;
    g.lineWidth = 2;
    g.beginPath();
    g.arc(0, 0, radius * 0.42, 0, Math.PI * 2);
    g.stroke();

    const coreR = radius * (0.16 + rms * 0.22 * react);
    g.fillStyle = white;
    g.beginPath();
    g.arc(0, 0, coreR, 0, Math.PI * 2);
    g.fill();

    // crosshair
    g.strokeStyle = white;
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(-radius * 1.3, 0);
    g.lineTo(radius * 1.3, 0);
    g.moveTo(0, -radius * 1.3);
    g.lineTo(0, radius * 1.3);
    g.stroke();

    g.restore();
  }

  // Helper: segmented vertical column (glyph stack)
  function drawGlyphColumn(cx, y0, y1, width, blocks, activeRatio) {
    const totalH = y1 - y0;
    const gap = 4;
    const bh = (totalH - gap * (blocks - 1)) / blocks;

    for (let i = 0; i < blocks; i++) {
      const y = y0 + i * (bh + gap);
      const active = i / blocks < activeRatio;
      const kind = i % 4;

      if (kind === 0) {
        // solid bar
        g.fillStyle = active ? white : '#1a1a1a';
        g.fillRect(cx - width / 2, y, width, bh);
      } else if (kind === 1) {
        // split twin bars
        g.fillStyle = active ? white : '#1a1a1a';
        g.fillRect(cx - width / 2, y, width * 0.42, bh);
        g.fillRect(cx + width * 0.08, y, width * 0.42, bh);
      } else if (kind === 2) {
        // hollow box
        g.strokeStyle = active ? white : '#333';
        g.lineWidth = 2;
        g.strokeRect(cx - width / 2 + 1, y + 1, width - 2, bh - 2);
        if (active) {
          g.fillStyle = white;
          g.fillRect(cx - width * 0.15, y + bh * 0.3, width * 0.3, bh * 0.4);
        }
      } else {
        // dotted teeth
        const n = 5;
        const tw = width / n;
        g.fillStyle = active ? white : '#222';
        for (let k = 0; k < n; k++) {
          g.fillRect(cx - width / 2 + k * tw, y, tw * 0.55, bh * 0.9);
        }
      }
    }
  }

  // Helper: radial sunburst burst
  function drawSunburst(cx, cy, rInner, rOuter, rays, energy) {
    g.strokeStyle = white;
    for (let i = 0; i < rays; i++) {
      const a = (i / rays) * Math.PI * 2 + t * 0.4;
      const len = rInner + (rOuter - rInner) * Math.min(1, energy * (0.6 + Math.sin(i * 2.3 + t * 3) * 0.4));
      g.lineWidth = i % 2 === 0 ? 2 : 1;
      g.globalAlpha = 0.55 + energy * 0.45;
      g.beginPath();
      g.moveTo(cx + Math.cos(a) * rInner, cy + Math.sin(a) * rInner);
      g.lineTo(cx + Math.cos(a) * len, cy + Math.sin(a) * len);
      g.stroke();
    }
    g.globalAlpha = 1;
  }

  // Helper: tick ruler
  function drawTickRuler(x0, x1, y, majorCount, energy) {
    const total = x1 - x0;
    const step = total / (majorCount * 4);
    const ticks = majorCount * 4;
    g.strokeStyle = white;
    for (let i = 0; i <= ticks; i++) {
      const x = x0 + i * step;
      const major = i % 4 === 0;
      const hgt = major ? 14 + energy * 18 * react : 6 + energy * 8 * react;
      g.lineWidth = major ? 2 : 1;
      g.beginPath();
      g.moveTo(x, y - hgt);
      g.lineTo(x, y);
      g.stroke();
    }
    g.beginPath();
    g.moveTo(x0, y);
    g.lineTo(x1, y);
    g.lineWidth = 1;
    g.stroke();
  }

  // Helper: braided spine
  function drawSpine(cx, y0, y1, width, energy) {
    const segs = 18;
    for (let i = 0; i < segs; i++) {
      const p = i / segs;
      const y = y0 + p * (y1 - y0);
      const ww = width * (0.35 + 0.65 * Math.sin(p * Math.PI));
      const offset = Math.sin(p * 22 + t * 2) * energy * 8;
      g.strokeStyle = white;
      g.lineWidth = 2;
      g.strokeRect(cx - ww / 2 + offset, y, ww, (y1 - y0) / segs - 3);
    }
  }

  // Helper: totem eye node
  function drawTotemEye(cx, cy, r, energy) {
    g.strokeStyle = white;
    g.lineWidth = 2;

    // outer diamond/lens
    g.beginPath();
    g.moveTo(cx, cy - r * 1.5);
    g.lineTo(cx + r * 0.9, cy);
    g.lineTo(cx, cy + r * 1.5);
    g.lineTo(cx - r * 0.9, cy);
    g.closePath();
    g.stroke();

    // inner iris
    g.fillStyle = '#000';
    g.beginPath();
    g.arc(cx, cy, r * 0.55, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = white;
    g.beginPath();
    g.arc(cx, cy, r * 0.55, 0, Math.PI * 2);
    g.stroke();

    // pupil pulse
    g.fillStyle = white;
    g.beginPath();
    g.arc(cx, cy, r * (0.15 + energy * 0.3 * react), 0, Math.PI * 2);
    g.fill();

    // eyelashes
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
      g.beginPath();
      g.moveTo(cx + Math.cos(a) * r * 0.55, cy + Math.sin(a) * r * 0.55);
      g.lineTo(cx + Math.cos(a) * r * 0.95, cy + Math.sin(a) * r * 0.95);
      g.stroke();
    }
  }

  // ── LAYOUT ────────────────────────────────────────────────
  const m = w * 0.03; // margin
  const cw = w / 3;

  // TOP: dial + ruler + capsules
  drawDial(w * 0.16, h * 0.10, w * 0.055, 28, 0.35 + low * 0.6);

  // top-center ruler bars
  drawTickRuler(w * 0.30, w * 0.66, h * 0.09, 12, mid);
  drawTickRuler(w * 0.30, w * 0.66, h * 0.14, 12, high);

  // top-center flare X
  drawSunburst(w * 0.56, h * 0.095, 6, w * 0.055, 24, mid);
  drawSunburst(w * 0.62, h * 0.095, 6, w * 0.055, 24, high);

  // top-right capsule pillars
  for (let i = 0; i < 3; i++) {
    const cx = w * (0.79 + i * 0.065);
    const cy = h * 0.10;
    const ch = h * 0.13;
    const cww = w * 0.045;
    g.fillStyle = '#000';
    g.strokeStyle = white;
    g.lineWidth = 1.5;
    g.beginPath();
    g.roundRect
      ? g.roundRect(cx - cww / 2, cy - ch / 2, cww, ch, cww / 2)
      : g.rect(cx - cww / 2, cy - ch / 2, cww, ch);
    g.fill();
    g.stroke();

    // internal ribs
    for (let r = 0; r < 14; r++) {
      const ry = cy - ch / 2 + (r / 14) * ch;
      const e = analysis ? analysis.bins[(i * 30 + r * 4) % 256] : 0.2;
      g.strokeStyle = e > 0.25 ? white : '#333';
      g.beginPath();
      g.moveTo(cx - cww * 0.35, ry);
      g.lineTo(cx + cww * 0.35, ry);
      g.stroke();
    }
  }

  // SECOND ROW: twin eyes + circular radial fan
  drawTotemEye(w * 0.10, h * 0.27, w * 0.035, low);
  drawTotemEye(w * 0.90, h * 0.27, w * 0.035, high);

  // big center radial fan (the bright disc from reference)
  const fanCX = w * 0.34, fanCY = h * 0.28;
  const fanR = w * 0.085;
  g.fillStyle = '#000';
  g.beginPath();
  g.arc(fanCX, fanCY, fanR, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = white;
  g.lineWidth = 2;
  g.beginPath();
  g.arc(fanCX, fanCY, fanR, 0, Math.PI * 2);
  g.stroke();

  const fanRays = 56;
  for (let i = 0; i < fanRays; i++) {
    const a = (i / fanRays) * Math.PI * 2 + t * 0.5;
    const e = analysis ? analysis.bins[Math.floor((i / fanRays) * 180)] : 0.2;
    const len = fanR * (0.25 + e * 0.7 * react);
    g.strokeStyle = e > 0.3 ? white : '#555';
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(fanCX, fanCY);
    g.lineTo(fanCX + Math.cos(a) * len, fanCY + Math.sin(a) * len);
    g.stroke();
  }

  // small dial next to fan
  drawDial(w * 0.50, h * 0.28, w * 0.025, 16, 0.3 + high * 0.7);

  // segmented arc blocks in center (3 rounded blocks)
  for (let i = 0; i < 3; i++) {
    const bx = w * 0.61, by = h * (0.235 + i * 0.028);
    g.fillStyle = '#000';
    g.strokeStyle = white;
    g.lineWidth = 1.5;
    g.beginPath();
    g.roundRect ? g.roundRect(bx, by, w * 0.09, h * 0.02, 6) : g.rect(bx, by, w * 0.09, h * 0.02);
    g.fill();
    g.stroke();
    for (let k = 0; k < 6; k++) {
      const e = analysis ? analysis.bins[(i * 40 + k * 10) % 256] : 0.2;
      g.fillStyle = e > 0.25 ? white : '#333';
      g.fillRect(bx + 4 + k * ((w * 0.09 - 8) / 6), by + 4, 4, h * 0.02 - 8);
    }
  }

  // THIRD ROW: twin braided spines + small boxes
  drawSpine(w * 0.13, h * 0.40, h * 0.62, w * 0.04, mid);
  drawSpine(w * 0.87, h * 0.44, h * 0.66, w * 0.04, high);

  // vertical glyph columns (5 columns across mid-section)
  for (let i = 0; i < 5; i++) {
    const cx = w * (0.24 + i * 0.065);
    const e = analysis ? analysis.bins[(i * 40 + 20) % 256] : 0.25;
    drawGlyphColumn(cx, h * 0.40, h * 0.62, w * 0.04, 12, 0.35 + e * 0.6);
  }

  // horizontal tick rulers (two)
  drawTickRuler(w * 0.18, w * 0.82, h * 0.66, 20, mid);
  drawTickRuler(w * 0.18, w * 0.82, h * 0.71, 20, low);

  // BOTTOM SECTION: 3 columns
  drawGlyphColumn(w * 0.14, h * 0.74, h * 0.94, w * 0.06, 10, 0.35 + high * 0.6);
  drawGlyphColumn(w * 0.30, h * 0.74, h * 0.94, w * 0.09, 8, 0.35 + low * 0.6);

  // stacked 3-box frame
  for (let i = 0; i < 3; i++) {
    const bx = w * 0.55, by = h * (0.74 + i * 0.065);
    g.strokeStyle = white;
    g.lineWidth = 2;
    g.strokeRect(bx, by, w * 0.11, h * 0.055);
    g.fillStyle = '#000';
    g.fillRect(bx + 4, by + 4, w * 0.11 - 8, h * 0.055 - 8);
  }

  // bottom-right capsule stack
  for (let i = 0; i < 2; i++) {
    const cx = w * (0.80 + i * 0.07);
    const cy = h * 0.84;
    const cww = w * 0.035;
    const ch = h * 0.13;
    g.strokeStyle = white;
    g.lineWidth = 1.5;
    g.beginPath();
    g.roundRect
      ? g.roundRect(cx - cww / 2, cy - ch / 2, cww, ch, cww / 2)
      : g.rect(cx - cww / 2, cy - ch / 2, cww, ch);
    g.fillStyle = '#000';
    g.fill();
    g.stroke();

    // inner spine
    for (let k = 0; k < 9; k++) {
      const e = analysis ? analysis.bins[(i * 50 + k * 8) % 256] : 0.2;
      g.fillStyle = e > 0.2 ? white : '#333';
      g.fillRect(cx - cww * 0.25, cy - ch / 2 + 6 + k * (ch / 9.5), cww * 0.5, 3);
    }
  }

  // small totem eyes at bottom
  drawTotemEye(w * 0.74, h * 0.94, w * 0.02, low);

  // side rail ticks left/right
  for (let y = 0; y < h; y += 12) {
    g.fillStyle = dim;
    g.fillRect(0, y, 6, 4);
    g.fillRect(w - 6, y, 6, 4);
  }

  // top + bottom seams
  g.fillStyle = white;
  g.fillRect(0, 0, w, 2);
  g.fillRect(0, h - 2, w, 2);

  // faint glitch tearing on high transients
  if (high > 0.45 || (lane.snare || 0) > 0.35) {
    for (let i = 0; i < 6; i++) {
      const y = Math.random() * h;
      const hh = 2 + Math.random() * 6;
      g.fillStyle = 'rgba(255,255,255,0.35)';
      g.fillRect(0, y, w, hh);
    }
  }
}