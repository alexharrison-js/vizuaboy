import { state } from './state.js';
import { getAnalysis, stereoFrame, getTime } from './audio-engine.js';
import { createAnalysisState, updateAnalysis } from './analysis.js';
import { drawDistortedBackground, syncBackgroundPlayback } from './background-media.js';

import terrain from './visualizers/terrain.js';
import orbit from './visualizers/orbit.js';
import bars from './visualizers/bars.js';
import particles from './visualizers/particles.js';
import hybrid from './visualizers/hybrid.js';
import minimal from './visualizers/minimal.js';
import y2k from './visualizers/y2k-matrix.js';
import chromatic from './visualizers/chromatic-prism.js';
import pointcloud from './visualizers/point-cloud.js';
import glitch from './visualizers/glitch-mosaic.js';
import dashboard from './visualizers/dashboard/index.js';
import datamosh from './visualizers/datamosh.js';
import algeventual from './visualizers/algeventual.js';
import pangMarta from './visualizers/pang-marta.js';
import strangeProjectors from './visualizers/strange-projectors.js';
import psychofuturist from './visualizers/psychofuturist.js';
import thermal from './visualizers/thermal.js';
import magi from './visualizers/magi.js';
import deadSea from './visualizers/dead-sea.js';
import angel from './visualizers/angel.js';
import neonStreams from './visualizers/neon-streams.js';
import eyeHelix from './visualizers/eye-helix.js';
import aesDistort from './visualizers/aes-distort.js';

const MODES = {
  terrain, orbit, bars, particles, hybrid, minimal,
  y2k, chromatic, pointcloud, glitch, dashboard,
  datamosh, algeventual,
  pang: pangMarta,
  strange: strangeProjectors,
  psycho: psychofuturist,
  thermal, magi,
  dead_sea: deadSea,
  angel,
  neon_streams: neonStreams,
  eye_helix: eyeHelix,
  aes_distort: aesDistort,
};

let canvas, ctx, raf = 0, last = 0;
let analysisState = createAnalysisState();
let liveAnalysis = null;
let liveStereo = null;
let lastReportedError = '';

function reportRenderError(mode, err) {
  const key = mode + '::' + (err?.message || String(err));
  if (key === lastReportedError) return;
  lastReportedError = key;
  const msg = `RENDER ERROR in mode "${mode}": ${err?.message || err}`;
  console.error('[vizuaboy]', msg, err);
  if (typeof window.vizuaboyDiag === 'function') window.vizuaboyDiag(msg);
}

export function initVisual(canvasEl) {
  canvas = canvasEl;
  ctx = canvas.getContext('2d', { alpha: false });
  resize();
  last = performance.now();
  raf = requestAnimationFrame(loop);
}

export function resize() {
  if (!canvas) return;
  const [aw, ah] = state.aspect.split(':').map(Number);
  const w = 1920;
  canvas.width = w;
  canvas.height = Math.round(w * ah / aw);
}

export function getCanvas() { return canvas; }

function loop(ts) {
  const dt = Math.min(0.05, (ts - last) / 1000 || 0);
  last = ts;
  const speed = 0.2 + state.motion * 2.2;
  state.phase += dt * speed;

  liveAnalysis = getAnalysis(state.driverId);
  analysisState = updateAnalysis(liveAnalysis, analysisState);
  liveStereo = stereoFrame(state.driverId);

  syncBackgroundPlayback(state.playing, getTime());
  try { render(ts / 1000, dt); }
  catch (err) { reportRenderError(state.mode, err); }

  raf = requestAnimationFrame(loop);
}

export function render(t, dt) {
  if (!ctx) return;
  const g = ctx, w = canvas.width, h = canvas.height;

  if (state.mode !== 'dashboard' || state.bgMedia) {
    g.fillStyle = state.bg;
    g.fillRect(0, 0, w, h);
  }

  let bgDrawn = false;
  if (state.bgMedia) {
    try {
      bgDrawn = drawDistortedBackground({ g, w, h, t, analysis: liveAnalysis, analysisState, state });
    } catch (err) { reportRenderError('background', err); }
  }

  const viz = MODES[state.mode] || hybrid;
  try {
    viz({
      g, w, h, t, dt,
      analysis: liveAnalysis,
      analysisState,
      stereo: liveStereo,
      state,
      bgDrawn,
    });
  } catch (err) {
    reportRenderError(state.mode, err);
    g.fillStyle = '#111'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#ff6b6b'; g.font = '24px ui-monospace,monospace';
    g.fillText('MODE ERROR', 40, 60);
  }
}

export function stopVisual() { cancelAnimationFrame(raf); }