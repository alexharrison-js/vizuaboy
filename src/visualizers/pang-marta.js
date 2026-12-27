// src/visualizers/pang-marta.js
// Saturated mosaic color-block grid eaten by dark cellular acid blobs
// + chromatic fringes + horizontal CRT scanlines (inspired by @pang.marta).

const BLOBS = [];
const TILES = [];

function initTiles(w, h) {
  TILES.length = 0;
  const cols = 6;
  const rows = 10;
  const cw = w / cols;
  const ch = h / rows;

  const colors = [
    '#00d4ff', '#0066ff', '#ff1e00', '#ff8a00',
    '#f2e600', '#6bff00', '#8800ff', '#ff00c8',
    '#ffffff', '#002266', '#8b0000', '#1a1a1a',
  ];

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      TILES.push({
        x: c * cw,
        y: r * ch,
        w: cw,
        h: ch,
        color: colors[(r * 3 + c * 5) % colors.length],
        phase: Math.random() * 6.28,
        freqBin: (r * cols + c) % 256,
      });
    }
  }
}

function initBlobs(w, h) {
  BLOBS.length = 0;
  const count = 14;
  for (let i = 0; i < count; i++) {
    BLOBS.push({
      x: Math.random() * w,
      y: Math.random() * h,
      r: 60 + Math.random() * 180,
      vx: (Math.random() - 0.5) * 0.3,
      vy: (Math.random() - 0.5) * 0.3,
      hue: Math.random() * 360,
      phase: Math.random() * 6.28,
    });
  }
}

export default function pangMarta({ g, w, h, t, analysis, analysisState, state }) {
  const react = state.reactivity / 0.75;
  const low = analysis ? analysis.low : 0.2;
  const mid = analysis ? analysis.mid : 0.2;
  const high = analysis ? analysis.high : 0.2;
  const rms = analysis ? analysis.rms : 0.12;

  if (!TILES.length || TILES[0].x + TILES[0].w > w + 2) initTiles(w, h);
  if (!BLOBS.length) initBlobs(w, h);

  // 1. Black backdrop
  g.fillStyle = '#000000';
  g.fillRect(0, 0, w, h);

  // 2. Mosaic color blocks
  for (const tile of TILES) {
    const energy = analysis ? analysis.bins[tile.freqBin] : 0.2;
    const pulse = 0.55 + 0.45 * Math.sin(t * 2.5 + tile.phase);
    const brightness = 0.35 + energy * 0.9 * react * pulse;

    // shift color hue slowly
    g.fillStyle = tile.color;
    g.globalAlpha = Math.min(1, brightness);

    // block may be partially covered by organic dark blobs, drawn later
    const shiftX = Math.sin(t * 1.3 + tile.phase) * energy * 24 * react;
    const shiftY = Math.cos(t * 1.1 + tile.phase) * energy * 24 * react;

    g.fillRect(tile.x + shiftX, tile.y + shiftY, tile.w + 1, tile.h + 1);
  }
  g.globalAlpha = 1;

  // 3. Organic dark cellular blobs (acid/mosh eats the tiles)
  for (const blob of BLOBS) {
    blob.x += blob.vx * (1 + low * 4 * react);
    blob.y += blob.vy * (1 + low * 4 * react);

    if (blob.x < -blob.r) blob.x = w + blob.r;
    if (blob.x > w + blob.r) blob.x = -blob.r;
    if (blob.y < -blob.r) blob.y = h + blob.r;
    if (blob.y > h + blob.r) blob.y = -blob.r;

    const energy = 0.4 + mid * 0.8 * react;
    const rr = blob.r * (0.6 + 0.4 * Math.sin(t * 1.7 + blob.phase) + energy * 0.5);

    // irregular multi-lobed metaball shape
    g.save();
    g.beginPath();
    const lobes = 12;
    for (let i = 0; i <= lobes; i++) {
      const a = (i / lobes) * Math.PI * 2;
      const noise = Math.sin(a * 3 + t * 2 + blob.phase) * 0.18 + Math.sin(a * 5 - t * 3) * 0.1;
      const r = rr * (1 + noise);
      const px = blob.x + Math.cos(a) * r;
      const py = blob.y + Math.sin(a) * r * 0.7;
      i === 0 ? g.moveTo(px, py) : g.lineTo(px, py);
    }
    g.closePath();

    // dark core (creates voids in the tile grid)
    g.fillStyle = '#000000';
    g.fill();

    // chromatic fringe (RGB split on the blob edge)
    g.strokeStyle = '#ff1e00';
    g.lineWidth = 3;
    g.stroke();

    g.strokeStyle = '#00d4ff';
    g.lineWidth = 2;
    g.stroke();

    g.restore();
  }

  // 4. Chromatic liquid edge highlights (bright swirls)
  g.save();
  g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 5; i++) {
    const cx = (Math.sin(t * 0.7 + i * 1.3) * 0.5 + 0.5) * w;
    const cy = (Math.cos(t * 0.6 + i * 0.9) * 0.5 + 0.5) * h;
    const rad = 80 + i * 60 + high * 180 * react;

    const grad = g.createRadialGradient(cx, cy, 0, cx, cy, rad);
    const hue = (i * 60 + t * 40) % 360;
    grad.addColorStop(0, `hsla(${hue}, 100%, 60%, ${0.25 + rms * 0.6})`);
    grad.addColorStop(0.5, `hsla(${(hue + 120) % 360}, 100%, 55%, 0.1)`);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad;
    g.beginPath();
    g.arc(cx, cy, rad, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();

  // 5. Horizontal CRT scanlines
  g.fillStyle = 'rgba(0,0,0,0.22)';
  for (let y = 0; y < h; y += 3) {
    g.fillRect(0, y, w, 1);
  }

  // 6. Occasional bright horizontal glitch bars on snare
  const lane = analysisState ? analysisState.laneHits : {};
  if ((lane.snare || 0) > 0.35) {
    for (let i = 0; i < 4; i++) {
      const y = Math.random() * h;
      g.fillStyle = i % 2 === 0 ? '#ffffff' : '#00d4ff';
      g.globalAlpha = 0.35;
      g.fillRect(0, y, w, 3);
    }
    g.globalAlpha = 1;
  }
}