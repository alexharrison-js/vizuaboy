import { state } from './state.js';

let videoEl = null;
let frameCanvas = null, frameCtx = null;
let effectCanvas = null, effectCtx = null;
let feedbackCanvas = null, feedbackCtx = null;

const VIDEO_EXTS = ['mp4', 'webm', 'mov', 'm4v', 'ogv', 'mkv'];
const IMAGE_EXTS = ['png', 'jpg', 'jpeg', 'webp', 'gif', 'avif', 'bmp'];

function extOf(name) {
  const i = name.lastIndexOf('.');
  return i >= 0 ? name.slice(i + 1).toLowerCase() : '';
}

export function ensureMediaCanvases() {
  if (!frameCanvas) {
    frameCanvas = document.createElement('canvas');
    frameCtx = frameCanvas.getContext('2d', { willReadFrequently: true });

    effectCanvas = document.createElement('canvas');
    effectCtx = effectCanvas.getContext('2d', { willReadFrequently: true });

    feedbackCanvas = document.createElement('canvas');
    feedbackCtx = feedbackCanvas.getContext('2d');
  }
}

export function loadBackgroundFile(file) {
  return new Promise((resolve, reject) => {
    const ext = extOf(file.name);
    const isVideoType = file.type.startsWith('video/') || VIDEO_EXTS.includes(ext);
    const isImageType = file.type.startsWith('image/') || IMAGE_EXTS.includes(ext);
    const url = URL.createObjectURL(file);

    if (isImageType && !isVideoType) {
      const img = new Image();

      img.onload = () => {
        if (!img.naturalWidth || !img.naturalHeight) {
          reject(Error('Image loaded but has no dimensions (corrupt file?)'));
          return;
        }

        state.bgMedia = {
          type: 'image',
          el: img,
          url,
          width: img.naturalWidth,
          height: img.naturalHeight,
        };

        resolve(state.bgMedia);
      };

      img.onerror = () => {
        reject(Error('Could not load image — unsupported format or corrupt file'));
      };

      img.src = url;
      return;
    }

    if (videoEl) {
      try { videoEl.pause(); } catch {}
      videoEl.remove();
      videoEl = null;
    }

    videoEl = document.createElement('video');
    videoEl.setAttribute('playsinline', '');
    videoEl.setAttribute('webkit-playsinline', '');
    videoEl.setAttribute('muted', '');
    videoEl.muted = true;
    videoEl.loop = true;
    videoEl.playsInline = true;
    videoEl.preload = 'auto';
    videoEl.crossOrigin = 'anonymous';

    const timeout = setTimeout(() => {
      reject(Error('Video load timed out — codec may be unsupported (MOV/MP4 H.264 recommended)'));
    }, 20000);

    videoEl.onloadeddata = () => {
      clearTimeout(timeout);
      state.bgMedia = {
        type: 'video',
        el: videoEl,
        url,
        width: videoEl.videoWidth,
        height: videoEl.videoHeight,
      };
      resolve(state.bgMedia);
    };

    videoEl.onerror = () => {
      clearTimeout(timeout);
      const code = videoEl.error?.code;
      const map = {
        1: 'aborted',
        2: 'network error',
        3: 'decode error (unsupported codec — try H.264 MP4 or WebM)',
        4: 'format not supported by this browser',
      };
      reject(Error('Video failed: ' + (map[code] || 'unknown')));
    };

    videoEl.src = url;
    videoEl.load();
  });
}

export function clearBackground() {
  if (videoEl) {
    try { videoEl.pause(); } catch {}
    videoEl.remove();
    videoEl = null;
  }

  if (state.bgMedia?.url) {
    URL.revokeObjectURL(state.bgMedia.url);
  }

  state.bgMedia = null;

  if (feedbackCtx) {
    feedbackCtx.clearRect(0, 0, feedbackCanvas.width, feedbackCanvas.height);
  }
}

export function syncBackgroundPlayback(playing, time) {
  if (!state.bgMedia || state.bgMedia.type !== 'video') return;

  const v = state.bgMedia.el;

  if (playing) {
    if (v.paused) v.play().catch(() => {});
    const dur = v.duration || 1;
    if (Math.abs(v.currentTime - (time % dur)) > 0.25) {
      try { v.currentTime = time % dur; } catch {}
    }
  } else if (!v.paused) {
    v.pause();
  }
}

function coverFit(ctx, src, sw, sh, dw, dh) {
  const sr = sw / sh;
  const dr = dw / dh;

  let cw, ch, cx, cy;

  if (sr > dr) {
    ch = sh;
    cw = sh * dr;
    cx = (sw - cw) / 2;
    cy = 0;
  } else {
    cw = sw;
    ch = sw / dr;
    cx = 0;
    cy = (sh - ch) / 2;
  }

  ctx.drawImage(src, cx, cy, cw, ch, 0, 0, dw, dh);
}

export function drawDistortedBackground({ g, w, h, t, analysis, analysisState, state }) {
  const media = state.bgMedia;
  if (!media) return false;

  ensureMediaCanvases();

  const pw = 640;
  const ph = Math.round(pw * h / w);

  if (frameCanvas.width !== pw || frameCanvas.height !== ph) {
    frameCanvas.width = pw;
    frameCanvas.height = ph;
    effectCanvas.width = pw;
    effectCanvas.height = ph;
    feedbackCanvas.width = pw;
    feedbackCanvas.height = ph;
  }

  const el = media.el;
  const sw = media.type === 'video' ? el.videoWidth : el.naturalWidth;
  const sh = media.type === 'video' ? el.videoHeight : el.naturalHeight;

  if (!sw || !sh) return false;

  frameCtx.clearRect(0, 0, pw, ph);
  coverFit(frameCtx, el, sw, sh, pw, ph);

  const mode = state.bgDistortMode;
  const amt = state.bgDistort;
  const react = state.reactivity / 0.75;
  const rms = analysis ? analysis.rms : 0.1;
  const low = analysis ? analysis.low : 0.2;
  const high = analysis ? analysis.high : 0.2;
  const lane = analysisState ? analysisState.laneHits : {};

  effectCtx.clearRect(0, 0, pw, ph);

  if (mode === 'chromatic') {
    const shift = Math.round((3 + rms * 26) * amt * react);

    effectCtx.globalCompositeOperation = 'lighter';
    effectCtx.globalAlpha = 0.55;

    effectCtx.filter = 'sepia(1) saturate(10) hue-rotate(-50deg)';
    effectCtx.drawImage(frameCanvas, -shift, 0);

    effectCtx.filter = 'sepia(1) saturate(10) hue-rotate(50deg)';
    effectCtx.drawImage(frameCanvas, shift, 0);

    effectCtx.filter = 'none';
    effectCtx.globalCompositeOperation = 'source-over';
    effectCtx.globalAlpha = 0.85;
    effectCtx.drawImage(frameCanvas, 0, 0);

    const strips = 28;
    const sh2 = ph / strips;

    for (let i = 0; i < strips; i++) {
      const wave = Math.sin(i * 0.6 + t * 3) * (4 + low * 34 * amt * react);
      effectCtx.drawImage(frameCanvas, 0, i * sh2, pw, sh2, wave, i * sh2, pw, sh2);
    }
  } else if (mode === 'ripple') {
    const strips = 60;
    const sh2 = ph / strips;

    for (let i = 0; i < strips; i++) {
      const band = analysis ? analysis.bins[Math.floor(i / strips * 255)] : 0;
      const dx = Math.sin(i * 0.35 + t * 4) * (band * 70 * amt * react);
      const dy = Math.cos(i * 0.22 + t * 2.5) * (band * 24 * amt * react);

      effectCtx.drawImage(frameCanvas, 0, i * sh2, pw, sh2, dx, i * sh2 + dy, pw, sh2 * 1.04);
    }
  } else if (mode === 'slices') {
    effectCtx.drawImage(frameCanvas, 0, 0);

    const slices = Math.round(12 + amt * 40);

    for (let i = 0; i < slices; i++) {
      const y = Math.random() * ph;
      const sh2 = 4 + Math.random() * 34;
      const dx = (Math.random() - 0.5) * 180 * amt * (0.35 + rms * 2.2);
      effectCtx.drawImage(frameCanvas, 0, y, pw, sh2, dx, y, pw, sh2);
    }

    const blocks = Math.round(amt * 26 * (0.4 + high * 3));

    for (let i = 0; i < blocks; i++) {
      const bw = 20 + Math.random() * 140;
      const bh = 10 + Math.random() * 80;
      const sx = Math.random() * (pw - bw);
      const sy = Math.random() * (ph - bh);
      const dx = sx + (Math.random() - 0.5) * 120 * amt;

      effectCtx.drawImage(frameCanvas, sx, sy, bw, bh, dx, sy, bw, bh);
    }

    if (lane.hat > 0.2) {
      effectCtx.fillStyle = 'rgba(0,0,0,0.35)';
      for (let y = 0; y < ph; y += 4) effectCtx.fillRect(0, y, pw, 1);
    }
  } else if (mode === 'pixelsort') {
    const rows = Math.round(80 + amt * 160);
    const rowH = ph / rows;

    for (let r = 0; r < rows; r++) {
      const energy = analysis ? analysis.bins[Math.floor(r / rows * 255)] : 0.2;
      const shift = Math.round((Math.random() - 0.5) * pw * (0.12 + energy * 0.65 * amt));

      effectCtx.drawImage(frameCanvas, 0, r * rowH, pw, rowH, shift, r * rowH, pw, rowH);

      if (energy > 0.45) {
        effectCtx.globalCompositeOperation = 'lighter';
        effectCtx.fillStyle = state.primary;
        effectCtx.globalAlpha = (energy - 0.45) * 1.6 * amt;
        effectCtx.fillRect(0, r * rowH, pw, rowH * 1.2);
        effectCtx.globalCompositeOperation = 'source-over';
        effectCtx.globalAlpha = 1;
      }
    }

    for (let i = 0; i < amt * 40; i++) {
      const x = Math.random() * pw;
      const ww = 2 + Math.random() * 14;
      effectCtx.drawImage(frameCanvas, x, 0, ww, ph, x + (Math.random() - 0.5) * 60, 0, ww, ph);
    }
  } else if (mode === 'dissolve') {
    effectCtx.drawImage(frameCanvas, 0, 0);

    const count = Math.round(400 + amt * 1400);

    for (let i = 0; i < count; i++) {
      const x = Math.random() * pw;
      const y = Math.random() * ph;
      const size = 1 + Math.random() * 4;
      const idx = Math.floor((x / pw) * 255);
      const energy = analysis ? analysis.bins[idx] : 0.2;
      const dx = x + Math.sin(y * 0.05 + t * 3) * (4 + energy * 40 * amt);
      const dy = y + Math.cos(x * 0.05 + t * 2) * (4 + energy * 30 * amt);

      effectCtx.fillStyle = i % 3 === 0
        ? state.primary
        : (i % 3 === 1 ? state.secondary : '#ffffff');

      effectCtx.globalAlpha = 0.25 + energy * amt;
      effectCtx.fillRect(dx, dy, size, size);
    }

    effectCtx.globalAlpha = 1;
  } else if (mode === 'feedback') {
    feedbackCtx.globalCompositeOperation = 'source-over';
    feedbackCtx.fillStyle = 'rgba(0,0,0,0.12)';
    feedbackCtx.fillRect(0, 0, pw, ph);
    feedbackCtx.globalAlpha = 0.7;
    feedbackCtx.drawImage(frameCanvas, 0, 0);
    feedbackCtx.globalAlpha = 1;

    effectCtx.drawImage(feedbackCanvas, 0, 0);

    const shift = Math.round((2 + rms * 18) * amt * react);
    effectCtx.globalCompositeOperation = 'lighter';
    effectCtx.globalAlpha = 0.4;
    effectCtx.drawImage(frameCanvas, shift, 0);
    effectCtx.drawImage(frameCanvas, -shift, 0);
    effectCtx.globalCompositeOperation = 'source-over';
    effectCtx.globalAlpha = 1;
  } else if (mode === 'y2k') {
    effectCtx.fillStyle = '#07030e';
    effectCtx.fillRect(0, 0, pw, ph);
    effectCtx.globalAlpha = 0.75;
    effectCtx.drawImage(frameCanvas, 0, 0);

    const shift = Math.round((4 + high * 14) * amt);
    effectCtx.globalCompositeOperation = 'lighter';
    effectCtx.globalAlpha = 0.35 * amt;
    effectCtx.drawImage(frameCanvas, shift, 0);
    effectCtx.drawImage(frameCanvas, -shift, 0);
    effectCtx.globalCompositeOperation = 'source-over';
    effectCtx.globalAlpha = 1;

    effectCtx.fillStyle = 'rgba(0,255,200,0.06)';
    for (let y = 0; y < ph; y += 3) effectCtx.fillRect(0, y, pw, 1);

    if ((lane.snare || 0) > 0.25 || (lane.hat || 0) > 0.35) {
      for (let i = 0; i < 12; i++) {
        const y = Math.random() * ph;
        const hh = 2 + Math.random() * 14;
        effectCtx.drawImage(frameCanvas, 0, y, pw, hh, (Math.random() - 0.5) * 90, y, pw, hh);
      }
    }
  } else if (mode === 'thermal') {
    // False-color / infrared / solarized landscape filter applied to uploaded media
    let imgData;
    try {
      imgData = frameCtx.getImageData(0, 0, pw, ph);
    } catch (e) {
      effectCtx.drawImage(frameCanvas, 0, 0);
      g.save();
      g.globalAlpha = state.bgOpacity;
      g.drawImage(effectCanvas, 0, 0, w, h);
      g.restore();
      return true;
    }

    const d = imgData.data;
    const look = Math.floor((t / 8) % 6);

    for (let i = 0; i < d.length; i += 4) {
      const r = d[i] / 255;
      const gr = d[i + 1] / 255;
      const b = d[i + 2] / 255;
      const lum = 0.299 * r + 0.587 * gr + 0.114 * b;
      let nr, ng, nb;

      if (look === 0) {
        nr = Math.min(1, lum * 1.15 + 0.35);
        ng = Math.min(1, lum * 0.45 + 0.08);
        nb = Math.min(1, lum * 1.25 + 0.5);
      } else if (look === 1) {
        if (lum > 0.5) {
          nr = Math.min(1, lum * 1.1 + 0.3);
          ng = Math.min(1, lum * 0.55);
          nb = Math.min(1, lum * 1.1 + 0.35);
        } else {
          nr = Math.min(1, lum * 0.6 + 0.1);
          ng = Math.min(1, lum * 1.0 + 0.25);
          nb = Math.min(1, lum * 0.55 + 0.2);
        }
      } else if (look === 2) {
        const edge = Math.abs(lum - 0.5) * 2;
        nr = Math.min(1, lum * 1.4 + edge * 0.2);
        ng = Math.min(1, (1 - lum) * 0.45 + edge * 0.15);
        nb = Math.min(1, lum * 0.9 + 0.35);
      } else if (look === 3) {
        if (lum > 0.48) {
          nr = Math.min(1, lum * 0.55);
          ng = Math.min(1, lum * 1.35);
          nb = Math.min(1, lum * 0.4);
        } else {
          nr = Math.min(1, lum * 1.3 + 0.15);
          ng = Math.min(1, lum * 0.45 + 0.05);
          nb = Math.min(1, lum * 1.25 + 0.25);
        }
      } else if (look === 4) {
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
      } else {
        if (lum > 0.5) {
          nr = Math.min(1, lum * 0.45);
          ng = Math.min(1, lum * 1.15 + 0.1);
          nb = Math.min(1, lum * 0.4);
        } else {
          nr = Math.min(1, lum * 1.0 + 0.45);
          ng = Math.min(1, lum * 1.0 + 0.4);
          nb = Math.min(1, lum * 0.9 + 0.3);
        }
      }

      const boost = 1 + (rms * 0.4 + high * 0.25) * react;
      d[i]     = Math.max(0, Math.min(255, nr * 255 * boost));
      d[i + 1] = Math.max(0, Math.min(255, ng * 255 * boost));
      d[i + 2] = Math.max(0, Math.min(255, nb * 255 * boost));
      d[i + 3] = 255;
    }

    effectCtx.putImageData(imgData, 0, 0);
  }

  g.save();
  g.globalAlpha = state.bgOpacity;
  g.drawImage(effectCanvas, 0, 0, w, h);
  g.restore();

  return true;
}