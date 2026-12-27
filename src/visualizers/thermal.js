// src/visualizers/thermal.js
// False-color / infrared / solarized psychedelic landscape filter suite.
// Cycles through 6 distinct looks and reacts to audio energy.

let offscreen = null;
let offCtx = null;

export default function thermal({ g, w, h, t, analysis, analysisState, state }) {
  const react = state.reactivity / 0.75;
  const rms = analysis ? analysis.rms : 0.12;
  const low = analysis ? analysis.low : 0.2;
  const high = analysis ? analysis.high : 0.2;

  // If we have an uploaded background, we'll process the current canvas pixels
  // that were already drawn by background-media's distortion pass.
  // Otherwise draw a procedural false-color horizon so it works standalone.
  if (!offscreen || offscreen.width !== w || offscreen.height !== h) {
    offscreen = document.createElement('canvas');
    offscreen.width = w;
    offscreen.height = h;
    offCtx = offscreen.getContext('2d', { willReadFrequently: true });
  }

  // Snapshot current canvas content
  offCtx.clearRect(0, 0, w, h);
  offCtx.drawImage(g.canvas, 0, 0);

  // If background wasn't drawn (no uploaded media), paint a procedural horizon
  if (!state.bgMedia) {
    // Procedural landscape with cloud/sky bands + ground
    const horizon = h * 0.42;
    for (let y = 0; y < h; y++) {
      if (y < horizon) {
        // sky gradient with cloud noise
        const v = y / horizon;
        const cloud = Math.sin(y * 0.05 + t * 0.8) * 0.5 + 0.5;
        const l = 45 + v * 35 + cloud * 20;
        offCtx.fillStyle = `hsl(${290 - v * 40}, 80%, ${l}%)`;
        offCtx.fillRect(0, y, w, 1);
      } else {
        // ground with ripple texture
        const gy = (y - horizon) / (h - horizon);
        const ripple = Math.sin(y * 0.4 + t * 2) * Math.cos(y * 0.15 - t) * 0.5 + 0.5;
        const l = 20 + ripple * 30 + gy * 25;
        offCtx.fillStyle = `hsl(${130 - gy * 60}, 70%, ${l}%)`;
        offCtx.fillRect(0, y, w, 1);
      }
    }

    // sun/sky blobs
    offCtx.fillStyle = 'rgba(255,255,255,0.6)';
    offCtx.beginPath();
    offCtx.arc(w * 0.7, h * 0.22, w * 0.12 + low * w * 0.05, 0, Math.PI * 2);
    offCtx.fill();
  }

  // Get pixels and apply the selected false-color transform
  let imgData;
  try {
    imgData = offCtx.getImageData(0, 0, w, h);
  } catch (e) {
    return;
  }
  const d = imgData.data;

  // Pick a look — either user-selectable via cycle or driven by time
  // We cycle every ~8 seconds through the 6 looks from the reference set
  const lookIndex = Math.floor((t / 8) % 6) + (state.paletteName === 'y2k' ? 1 : 0);
  const look = lookIndex % 6;

  // Helper: luminance
  // Apply look per pixel
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i] / 255;
    const gr = d[i + 1] / 255;
    const b = d[i + 2] / 255;
    const lum = 0.299 * r + 0.587 * gr + 0.114 * b;

    let nr, ng, nb;

    switch (look) {
      case 0: {
        // Magenta Wash — whole scene hot pink/violet infrared
        nr = Math.min(1, lum * 1.15 + 0.35);
        ng = Math.min(1, lum * 0.45 + 0.08);
        nb = Math.min(1, lum * 1.25 + 0.5);
        break;
      }
      case 1: {
        // Violet / Peach duotone — sky violet, sea pink, ground teal-green
        const upper = lum > 0.5;
        if (upper) {
          nr = Math.min(1, lum * 1.1 + 0.3);
          ng = Math.min(1, lum * 0.55);
          nb = Math.min(1, lum * 1.1 + 0.35);
        } else {
          nr = Math.min(1, lum * 0.6 + 0.1);
          ng = Math.min(1, lum * 1.0 + 0.25);
          nb = Math.min(1, lum * 0.55 + 0.2);
        }
        break;
      }
      case 2: {
        // Hot Pink / Indigo Solarize — high contrast + cyan edges
        const edge = Math.abs(lum - 0.5) * 2;
        nr = Math.min(1, lum * 1.4 + edge * 0.2);
        ng = Math.min(1, (1 - lum) * 0.45 + edge * 0.15);
        nb = Math.min(1, lum * 0.9 + 0.35);
        break;
      }
      case 3: {
        // Acid Green Threshold — neon green top, magenta/purple ground
        if (lum > 0.48) {
          nr = Math.min(1, lum * 0.55);
          ng = Math.min(1, lum * 1.35);
          nb = Math.min(1, lum * 0.4);
        } else {
          nr = Math.min(1, lum * 1.3 + 0.15);
          ng = Math.min(1, lum * 0.45 + 0.05);
          nb = Math.min(1, lum * 1.25 + 0.25);
        }
        break;
      }
      case 4: {
        // Solarized Rainbow Thermal — hue from luminance, high saturation
        const hue = (lum * 320 + t * 40) % 360;
        const c = 0.75;
        const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
        let rr = 0, gg = 0, bb = 0;
        if (hue < 60) { rr = c; gg = x; }
        else if (hue < 120) { rr = x; gg = c; }
        else if (hue < 180) { gg = c; bb = x; }
        else if (hue < 240) { gg = x; bb = c; }
        else if (hue < 300) { rr = x; bb = c; }
        else { rr = c; bb = x; }
        nr = rr; ng = gg; nb = bb;
        break;
      }
      default: {
        // Green / Cream Infrared — green sky, cream/pale ground
        if (lum > 0.5) {
          nr = Math.min(1, lum * 0.45);
          ng = Math.min(1, lum * 1.15 + 0.1);
          nb = Math.min(1, lum * 0.4);
        } else {
          nr = Math.min(1, lum * 1.0 + 0.45);
          ng = Math.min(1, lum * 1.0 + 0.4);
          nb = Math.min(1, lum * 0.9 + 0.3);
        }
        break;
      }
    }

    // Audio-reactive brightness / saturation lift
    const boost = 1 + (rms * 0.4 + high * 0.25) * react;
    d[i]     = Math.max(0, Math.min(255, nr * 255 * boost));
    d[i + 1] = Math.max(0, Math.min(255, ng * 255 * boost));
    d[i + 2] = Math.max(0, Math.min(255, nb * 255 * boost));
    d[i + 3] = 255;
  }

  offCtx.putImageData(imgData, 0, 0);

  // Draw processed image
  g.drawImage(offscreen, 0, 0);

  // Subtle scanlines + bloom on transients
  g.fillStyle = 'rgba(0,0,0,0.1)';
  for (let y = 0; y < h; y += 3) g.fillRect(0, y, w, 1);

  const lane = analysisState ? analysisState.laneHits : {};
  if ((lane.snare || 0) > 0.35) {
    g.fillStyle = 'rgba(255,255,255,0.08)';
    g.fillRect(0, 0, w, h);
  }
}