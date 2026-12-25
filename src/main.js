// src/main.js — cache-bust version 3
import { bindUI, setStatus, showError, showUploadProgress } from './ui.js?v=3';
import { initVisual } from './visual-engine.js?v=3';
import { state } from './state.js?v=3';
import { getTime } from './audio-engine.js?v=3';

/* ─────────────────────────────────────────────────────────────
   VISIBLE DIAGNOSTIC BANNER (iOS Chrome has no easy DevTools)
   ───────────────────────────────────────────────────────────── */

const diagEl = document.getElementById('boot-diag');
const diagLines = [];

function diag(msg) {
  const line = `[${new Date().toISOString().slice(11, 19)}] ${msg}`;
  diagLines.push(line);
  console.log('[vizuaboy boot]', msg);
  if (diagEl) {
    diagEl.style.display = 'block';
    diagEl.textContent = diagLines.join('\n');
  }
}

window.addEventListener('error', e => {
  diag('window error: ' + (e.message || e.error?.message || 'unknown') +
       (e.filename ? ' @ ' + e.filename.split('/').pop() + ':' + e.lineno : ''));
});

window.addEventListener('unhandledrejection', e => {
  diag('unhandled rejection: ' + (e.reason?.message || String(e.reason)));
});

/* ─────────────────────────────────────────────────────────────
   MODULE SELF-CHECK — catches missing 404 files on GitHub Pages
   ───────────────────────────────────────────────────────────── */

const EXPECTED_MODULES = [
  './src/state.js',
  './src/audio-engine.js',
  './src/midi.js',
  './src/analysis.js',
  './src/palette.js',
  './src/background-media.js',
  './src/visual-engine.js',
  './src/export.js',
  './src/zip.js',
  './src/ui.js',
  './src/visualizers/terrain.js',
  './src/visualizers/orbit.js',
  './src/visualizers/bars.js',
  './src/visualizers/particles.js',
  './src/visualizers/hybrid.js',
  './src/visualizers/minimal.js',
  './src/visualizers/y2k-matrix.js',
  './src/visualizers/chromatic-prism.js',
  './src/visualizers/point-cloud.js',
  './src/visualizers/glitch-mosaic.js',
  './src/visualizers/dashboard/index.js',
  './src/visualizers/dashboard/vector.js',
  './src/visualizers/dashboard/spectrum.js',
  './src/visualizers/dashboard/roll.js',
  './src/visualizers/dashboard/aux.js',
  './src/visualizers/dashboard/lanes.js',
  './src/visualizers/dashboard/keys.js',
];

async function selfCheck() {
  const missing = [];
  await Promise.all(EXPECTED_MODULES.map(async path => {
    try {
      const res = await fetch(path, { method: 'GET', cache: 'no-store' });
      if (!res.ok) missing.push(`${path} → HTTP ${res.status}`);
    } catch (err) {
      missing.push(`${path} → ${err.message || 'fetch failed'}`);
    }
  }));
  if (missing.length) {
    diag('MISSING MODULE FILES on server:\n  ' + missing.join('\n  '));
    diag('→ Push the missing files to your repo and reload. Nothing will work until they exist.');
  } else {
    diag('All ' + EXPECTED_MODULES.length + ' module files reachable ✓');
  }
  return missing;
}

/* ─────────────────────────────────────────────────────────────
   DOCUMENT-LEVEL FILE INPUT DELEGATION (fires even if bindUI fails)
   ───────────────────────────────────────────────────────────── */

document.addEventListener('change', e => {
  const el = e.target;
  if (!el || !el.matches) return;
  if (el.id === 'files' || el.id === 'bgFiles') {
    diag(`change fired on #${el.id} with ${el.files?.length || 0} file(s)`);
  }
}, true);

/* ─────────────────────────────────────────────────────────────
   BOOT
   ───────────────────────────────────────────────────────────── */

async function boot() {
  diag('boot starting');

  if (!window.AudioContext && !window.webkitAudioContext) {
    diag('WARNING: Web Audio API unavailable in this browser');
  }

  // First: self-check module availability — gives instant feedback on 404s
  await selfCheck();

  const canvas = document.getElementById('visual');
  if (!canvas) {
    diag('FATAL: #visual canvas element not found in HTML');
    return;
  }

  try {
    initVisual(canvas);
    diag('initVisual OK');
  } catch (err) {
    diag('initVisual FAILED: ' + (err?.message || err));
  }

  try {
    bindUI();
    diag('bindUI OK');
  } catch (err) {
    diag('bindUI FAILED: ' + (err?.message || err));
    showError('UI failed to bind: ' + (err?.message || err));
  }

  setInterval(() => {
    const el = document.getElementById('clock');
    if (!el) return;
    const t = getTime() || state.phase;
    const s = Math.floor(Math.max(0, t));
    el.textContent =
      String(Math.floor(s / 60)).padStart(2, '0') +
      ':' +
      String(s % 60).padStart(2, '0');
  }, 200);

  diag('boot complete');
}

boot().catch(err => {
  diag('BOOT CRASHED: ' + (err?.message || err));
  showError('Boot failed: ' + (err?.message || err));
});