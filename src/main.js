import { bindUI, setStatus } from './ui.js';
import { initVisual } from './visual-engine.js';
import { state } from './state.js';
import { getTime } from './audio-engine.js';

const canvas = document.getElementById('visual');

if (canvas) {
  initVisual(canvas);
} else {
  console.error('[vizuaboy] #visual canvas not found');
}

bindUI();

// Update overlay clock from live audio time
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

if (!window.AudioContext && !window.webkitAudioContext) {
  setStatus('Web Audio API unavailable in this browser');
}