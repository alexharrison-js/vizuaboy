import { bindUI, setStatus } from './ui.js';
import { initVisual } from './visual-engine.js';
import { state } from './state.js';

initVisual(document.getElementById('visual'));
bindUI();

// Update overlay clock
setInterval(() => {
  const el = document.getElementById('clock');
  if (!el) return;
  const t = state.phase;
  const s = Math.floor(t);
  el.textContent = String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
}, 200);

if (!window.AudioContext && !window.webkitAudioContext) {
  setStatus('Web Audio API unavailable in this browser');
}