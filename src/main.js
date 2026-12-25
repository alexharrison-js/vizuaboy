// src/main.js — cache-bust version 5
import './boot-flag.js?v=5';
import { bindUI, setStatus, showError, showUploadProgress } from './ui.js?v=5';
import { initVisual } from './visual-engine.js?v=5';
import { state } from './state.js?v=5';
import { getTime } from './audio-engine.js?v=5';

function diag(msg) {
  if (typeof window.vizuaboyDiag === 'function') {
    window.vizuaboyDiag(msg);
  } else {
    console.log('[vizuaboy]', msg);
  }
}

window.addEventListener('error', e => {
  diag('window error: ' + (e.message || e.error?.message || 'unknown'));
});

window.addEventListener('unhandledrejection', e => {
  diag('unhandled rejection: ' + (e.reason?.message || String(e.reason)));
});

async function boot() {
  diag('main.js boot() starting');

  if (!window.AudioContext && !window.webkitAudioContext) {
    diag('WARNING: Web Audio API unavailable in this browser');
  }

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