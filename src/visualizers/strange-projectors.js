// src/visualizers/strange-projectors.js
// Nested rounded-square CRT tunnel + rainbow vertical/horizontal datamosh
// smear curtains + yellow-bar / green-dither matrix core.
// Inspired by @_brandoneversole "Strange Projectors".

export default function strangeProjectors({ g, w, h, t, analysis, analysisState, state }) {
  const react = state.reactivity / 0.75;
  const low = analysis ? analysis.low : 0.2;
  const mid = analysis ? analysis.mid : 0.2;
  const high = analysis ? analysis.high : 0.2;
  const rms = analysis ? analysis.rms : 0.15;
  const lane = analysisState ? analysisState.laneHits : {};

  const cx = w / 2;
  const cy = h / 2;

  // 1. Deep backdrop
  g.fillStyle = '#06020a';
  g.fillRect(0, 0, w, h);

  // 2. Rainbow vertical smear curtains top & bottom (the datamosh strips)
  const stripCount = 180;
  const stripW = w / stripCount;

  // TOP curtain
  const topH = h * 0.26;
  for (let i = 0; i < stripCount; i++) {
    const binIdx = Math.floor((i / stripCount) * 255);
    const e = analysis ? analysis.bins[binIdx] : 0.2;
    const hue = (i * 2 + t * 90) % 360;
    const len = topH * (0.25 + e * 0.95 * react) * (0.6 + 0.4 * Math.sin(i * 0.3 + t * 4));
    const x = i * stripW;

    g.fillStyle = `hsla(${hue}, 100%, ${50 + e * 25}%, ${0.35 + e * 0.6})`;
    g.fillRect(x, 0, stripW * 0.9, len);

    // secondary RGB shifted copy
    if (e > 0.35) {
      g.fillStyle = `hsla(${(hue + 180) % 360}, 100%, 60%, 0.25)`;
      g.fillRect(x + 2, 0, stripW * 0.6, len * 0.7);
    }
  }

  // BOTTOM curtain
  for (let i = 0; i < stripCount; i++) {
    const binIdx = Math.floor((i / stripCount) * 255);
    const e = analysis ? analysis.bins[binIdx] : 0.2;
    const hue = (i * 2 + t * 90 + 180) % 360;
    const len = topH * (0.25 + e * 0.95 * react) * (0.6 + 0.4 * Math.cos(i * 0.3 + t * 4));
    const x = i * stripW;

    g.fillStyle = `hsla(${hue}, 100%, ${50 + e * 25}%, ${0.35 + e * 0.6})`;
    g.fillRect(x, h - len, stripW * 0.9, len);
  }

  // 3. Nested rounded-square CRT tunnel rings
  const ringCount = 8;
  for (let i = ringCount - 1; i >= 0; i--) {
    const p = i / ringCount;
    const padX = w * (0.12 + p * 0.28);
    const padY = h * (0.20 + p * 0.28);
    const rw = w - padX * 2;
    const rh = h - padY * 2;
    const rad = 40 + p * 60;

    // chromatic split outer / inner borders
    g.save();
    g.strokeStyle = `hsla(${(i * 45 + t * 60) % 360}, 100%, 60%, ${0.55 + high * 0.4})`;
    g.lineWidth = 4 + (1 - p) * 6;

    g.beginPath();
    if (g.roundRect) g.roundRect(padX, padY, rw, rh, rad);
    else g.rect(padX, padY, rw, rh);
    g.stroke();

    // RGB offset shadow
    g.strokeStyle = 'rgba(255,30,120,0.35)';
    g.lineWidth = 2;
    g.beginPath();
    if (g.roundRect) g.roundRect(padX - 4, padY - 2, rw, rh, rad);
    else g.rect(padX - 4, padY - 2, rw, rh);
    g.stroke();

    g.strokeStyle = 'rgba(0,200,255,0.35)';
    g.beginPath();
    if (g.roundRect) g.roundRect(padX + 4, padY + 2, rw, rh, rad);
    else g.rect(padX + 4, padY + 2, rw, rh);
    g.stroke();
    g.restore();
  }

  // 4. Central matrix payload (yellow bar-matrix / green dither)
  const coreW = w * 0.44;
  const coreH = h * 0.34;
  const coreX = cx - coreW / 2;
  const coreY = cy - coreH / 2;

  g.save();
  g.beginPath();
  if (g.roundRect) g.roundRect(coreX, coreY, coreW, coreH, 22);
  else g.rect(coreX, coreY, coreW, coreH);
  g.clip();

  // choose payload type by audio or by alternation (yellow matrix ↔ green terrain)
  const modeSwitch = Math.floor((t * 0.25) % 2) === 0;

  if (modeSwitch) {
    // Yellow black-bar matrix (stacked horizontal bars)
    g.fillStyle = '#0a0a06';
    g.fillRect(coreX, coreY, coreW, coreH);

    const rows = 30;
    const rowH = coreH / rows;

    for (let r = 0; r < rows; r++) {
      const e = analysis ? analysis.bins[(r * 3) % 256] : 0.25;
      const y = coreY + r * rowH;

      // brick pattern
      const offset = (r % 2) * 0.5;
      const bricks = 4;
      for (let b = -1; b < bricks; b++) {
        const bw = (coreW / bricks) * (0.6 + 0.4 * Math.sin(r * 0.9 + b + t * 2));
        const bx = coreX + (b + offset) * (coreW / bricks);
        const active = (Math.sin(r * 1.3 + b * 2.1 + t * 3) * 0.5 + 0.5) < (0.35 + e * 0.65 * react);

        g.fillStyle = active
          ? `hsl(${52 + e * 18}, 100%, ${55 + e * 20}%)`
          : '#2a2208';
        g.fillRect(bx + 2, y + 2, bw - 4, rowH - 4);
      }
    }
  } else {
    // Green dithered raster / matrix terrain
    const grad = g.createLinearGradient(coreX, coreY, coreX, coreY + coreH);
    grad.addColorStop(0, '#173a1c');
    grad.addColorStop(0.5, '#2e7a3d');
    grad.addColorStop(1, '#0d2410');
    g.fillStyle = grad;
    g.fillRect(coreX, coreY, coreW, coreH);

    // dithered dots / glyph rows
    const cols = 60;
    const rows = 44;
    const cw = coreW / cols;
    const ch = coreH / rows;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const e = analysis ? analysis.bins[(c * 3 + r) % 256] : 0.15;
        const px = coreX + c * cw;
        const py = coreY + r * ch;
        const wave = Math.sin(c * 0.3 + t * 2) * Math.cos(r * 0.25 - t * 1.5);
        const v = 0.5 + wave * 0.5 + e * 0.5;
        if (v > 0.5) {
          g.fillStyle = `rgba(180, 255, 140, ${0.25 + v * 0.6})`;
          g.fillRect(px, py, cw * 0.7, ch * 0.6);
        }
      }
    }
  }
  g.restore();

  // 5. Inner bright frame around the core
  g.strokeStyle = '#ffffff';
  g.lineWidth = 3;
  g.beginPath();
  if (g.roundRect) g.roundRect(coreX, coreY, coreW, coreH, 22);
  else g.rect(coreX, coreY, coreW, coreH);
  g.stroke();

  // 6. Flash on snare/kick
  if ((lane.snare || 0) > 0.35 || (lane.kick || 0) > 0.4) {
    g.fillStyle = `rgba(255,255,255,${0.08 + rms * 0.12})`;
    g.fillRect(0, 0, w, h);
  }

  // 7. Fine CRT scanlines over everything
  g.fillStyle = 'rgba(0,0,0,0.18)';
  for (let y = 0; y < h; y += 3) g.fillRect(0, y, w, 1);
}