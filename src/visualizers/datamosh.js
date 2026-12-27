// src/visualizers/datamosh.js
// Visual-simulation datamosh: previous-frame block displacement + feedback smear
// + audio-driven motion vectors + transient macroblock corruption bursts.

let prevCanvas = null;
let prevCtx = null;
let tempCanvas = null;
let tempCtx = null;

export default function datamosh({ g, w, h, t, analysis, analysisState, state }) {
  const react = state.reactivity / 0.75;
  const rms = analysis ? analysis.rms : 0.1;
  const low = analysis ? analysis.low : 0.2;
  const high = analysis ? analysis.high : 0.2;
  const lane = analysisState ? analysisState.laneHits : {};

  if (!prevCanvas || prevCanvas.width !== w || prevCanvas.height !== h) {
    prevCanvas = document.createElement('canvas');
    prevCanvas.width = w;
    prevCanvas.height = h;
    prevCtx = prevCanvas.getContext('2d', { willReadFrequently: true });

    tempCanvas = document.createElement('canvas');
    tempCanvas.width = w;
    tempCanvas.height = h;
    tempCtx = tempCanvas.getContext('2d', { willReadFrequently: true });
  }

  // Capture current frame (what's on canvas right now, before we overwrite it)
  tempCtx.clearRect(0, 0, w, h);
  tempCtx.drawImage(g.canvas, 0, 0);

  const currImage = tempCtx.getImageData(0, 0, w, h);
  const curr = currImage.data;

  let prev = null;
  if (prevCtx) {
    try {
      prev = prevCtx.getImageData(0, 0, w, h).data;
    } catch (e) {
      prev = null;
    }
  }

  const outImage = new ImageData(w, h);
  const out = outImage.data;

  // Larger detail = smaller blocks (finer mosh)
  const blockSize = Math.max(8, Math.round(48 - state.detail * 34));
  const cols = Math.ceil(w / blockSize);
  const rows = Math.ceil(h / blockSize);

  const vectorStrength = (low * 0.65 + rms * 0.35) * react * 2.4;
  const corruptBurst = (lane.snare || 0) > 0.32 || (lane.hat || 0) > 0.45 || high > 0.55;

  for (let by = 0; by < rows; by++) {
    for (let bx = 0; bx < cols; bx++) {
      const x0 = bx * blockSize;
      const y0 = by * blockSize;
      const x1 = Math.min(x0 + blockSize, w);
      const y1 = Math.min(y0 + blockSize, h);

      const freqIdx = Math.min(255, Math.floor((bx / cols) * 255));
      const energy = analysis ? analysis.bins[freqIdx] : 0.15;

      const angle = (bx * 0.37 + by * 0.73 + t * 1.9) * Math.PI * 2;
      const mag = energy * vectorStrength * blockSize * 0.9;
      const dx = Math.round(Math.cos(angle) * mag);
      const dy = Math.round(Math.sin(angle) * mag);

      const blend = Math.min(1, energy * react * 2.1);

      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          const oIdx = (y * w + x) * 4;
          const cIdx = oIdx;

          if (prev && blend > 0.02) {
            const sx = Math.max(0, Math.min(w - 1, x + dx));
            const sy = Math.max(0, Math.min(h - 1, y + dy));
            const pIdx = (sy * w + sx) * 4;

            const pW = 0.25 + blend * 0.75;
            const cW = 1 - pW;

            out[oIdx]     = prev[pIdx]     * pW + curr[cIdx]     * cW;
            out[oIdx + 1] = prev[pIdx + 1] * pW + curr[cIdx + 1] * cW;
            out[oIdx + 2] = prev[pIdx + 2] * pW + curr[cIdx + 2] * cW;
            out[oIdx + 3] = 255;
          } else {
            out[oIdx]     = curr[cIdx];
            out[oIdx + 1] = curr[cIdx + 1];
            out[oIdx + 2] = curr[cIdx + 2];
            out[oIdx + 3] = 255;
          }
        }
      }

      // Transient corruption burst
      if (corruptBurst && Math.random() < 0.35) {
        const cx = x0 + Math.floor(Math.random() * Math.max(1, x1 - x0));
        const cy = y0 + Math.floor(Math.random() * Math.max(1, y1 - y0));
        const cw = Math.floor(blockSize * (0.35 + Math.random() * 0.65));
        const ch = Math.floor(blockSize * (0.35 + Math.random() * 0.65));
        const cr = Math.floor(120 + Math.random() * 135);
        const cg = Math.floor(40 + Math.random() * 200);
        const cb = Math.floor(180 + Math.random() * 75);

        for (let yy = cy; yy < Math.min(h, cy + ch); yy++) {
          for (let xx = cx; xx < Math.min(w, cx + cw); xx++) {
            const idx = (yy * w + xx) * 4;
            out[idx] = cr;
            out[idx + 1] = cg;
            out[idx + 2] = cb;
            out[idx + 3] = 255;
          }
        }
      }
    }
  }

  g.putImageData(outImage, 0, 0);

  // Save current frame as previous for next tick
  if (prevCtx) {
    prevCtx.clearRect(0, 0, w, h);
    prevCtx.drawImage(tempCanvas, 0, 0);
  }

  // Subtle CRT scanlines
  g.fillStyle = 'rgba(0,0,0,0.12)';
  for (let y = 0; y < h; y += 3) {
    g.fillRect(0, y, w, 1);
  }
}