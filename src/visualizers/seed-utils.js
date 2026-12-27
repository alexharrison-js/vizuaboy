// src/visualizers/seed-utils.js
// Deterministic-yet-mutable PRNG + seed mixer for randomness control.

export function hashString(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Build a seed for a visualizer.
 * - At randomness=0 → completely deterministic (same seed every time).
 * - At randomness=1 → mixes time, variationSalt, and audio energy so every
 *   run and every reseed produces a totally different composition.
 */
export function makeSeed(mode, state, analysis, extra = 0) {
  const r = Math.max(0, Math.min(1, state.randomness || 0));
  const base = hashString(mode) ^ 0x9e3779b9;

  // Mix a little audio energy (constant over the whole track) so different
  // tracks produce different worlds.
  const rms = analysis ? analysis.rms : 0.1;
  const audioBit = Math.floor(rms * 100000) | 0;

  // Time quantized to the slider — 0 means ignore time completely.
  const timeQuant = r > 0.05
    ? Math.floor(Date.now() / 9000) * Math.floor(r * 100000)
    : 0;

  const salt = (state.variationSalt || 1) * Math.floor(r * 100000 + 1);
  const extraBit = Math.floor(extra * 100000);

  const mixed = base
    ^ Math.imul(audioBit, Math.floor(1 + r * 7919))
    ^ Math.imul(timeQuant, Math.floor(r * 104729))
    ^ Math.imul(salt, 6277763)
    ^ Math.imul(extraBit, 13);

  return (mixed >>> 0) || 1;
}

export function mulberry32(a) {
  return function () {
    a |= 0;
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function makeRng(seed) {
  return mulberry32(seed);
}

/**
 * Blends two numbers based on how far the "lock" is applied:
 * low randomness → strict seed value; high randomness → re-rolls.
 */
export function blendByRandomness(seedVal, liveVal, randomness) {
  const r = Math.max(0, Math.min(1, randomness));
  return seedVal * (1 - r) + liveVal * r;
}

/**
 * Random pick from array — uses the passed RNG so it stays deterministic.
 */
export function pick(rng, arr) {
  return arr[Math.floor(rng() * arr.length) % arr.length];
}