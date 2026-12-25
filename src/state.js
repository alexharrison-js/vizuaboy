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

  paletteName: 'ember',
  bg: '#101116',
  primary: '#ff6047',
  secondary: '#b8f36b',
  grid: '#30333d',
  colorMix: 0.45,
  glow: 0.45,

  // background media distortion
  bgMedia: null,           // { type:'image'|'video', el, url, width, height }
  bgDistortMode: 'slices',
  bgOpacity: 0.85,
  bgDistort: 0.7,

  aspect: '16:9',
  qualityMbps: 5,
  fps: 30,
  title: 'SEQUENCE / VISUAL',
  embedAudio: true,
  includeWav: true,
};

export function activeAudio() {
  return state.sources.filter(s => s.kind === 'audio' && !s.muted);
}