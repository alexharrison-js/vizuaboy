// src/boot-flag.js
// Loaded first via a side-effect import in main.js. Its only job is to
// mark the module graph as "executed" so the inline watchdog in index.html
// can tell the difference between "main.js ran" and "modules failed to load".
window.__VIZUABOY_BOOTED__ = true;
if (typeof window.vizuaboyDiag === 'function') {
  window.vizuaboyDiag('boot-flag.js executed');
}