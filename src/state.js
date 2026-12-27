export const state = {
  playing: false,
  phase: 0,

  sources: [],
  driverId: 'mix',

  mode: 'dashboard',
  reactivity: 0.75,
  motion: 0.5,
  detail: 0.65,
  depth: 0.65,
  bloom: true,
  overlay: true,

  // NEW: randomness / variation control
  randomness: 0.65,      // 0 = deterministic, 1 = fully randomized
  variationSalt: 1,      // bumped by RESEED button; changes the seed

  paletteName: 'ember',
  bg: '#101116',
  primary: '#ff6047',
  secondary: '#b8f36b',
  grid: '#30333d',
  colorMix: 0.45,
  glow: 0.45,

  bgMedia: null,
  bgDistortMode: 'slices',
  bgOpacity: 0.85,
  bgDistort: 0.7,

  aspect: '16:9',
  qualityMbps: 5,
  fps: 30,
  title: 'SEQUENCE / VISUAL',
  embedAudio: true,
  includeWav: true,
  saveToPhotos: false,
};

export function activeAudio() {
  return state.sources.filter(s => s.kind === 'audio' && !s.muted);
}