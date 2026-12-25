export const PALETTES = {
  ember: ['#101116', '#ff6047', '#b8f36b', '#30333d'],
  acid:  ['#10170f', '#c7f36b', '#ff7b45', '#35412e'],
  ice:   ['#0b1520', '#68d8ff', '#d2f5ff', '#244050'],
  uv:    ['#151020', '#b28cff', '#ff78b8', '#39294e'],
  y2k:   ['#090411', '#00ffc8', '#ff00c8', '#3a0a4a'],
  mono:  ['#101010', '#eeeeee', '#888888', '#3b3b3b'],
};

export function hexToRgb(h) {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function mix(hexA, hexB, t) {
  const a = hexToRgb(hexA), b = hexToRgb(hexB);
  return `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(',')})`;
}

export function mixRgb(rgbA, rgbB, t) {
  return `rgb(${rgbA.map((v, i) => Math.round(v + (rgbB[i] - v) * t)).join(',')})`;
}

export function randomPalette() {
  const h = () => Math.floor(Math.random() * 220 + 25).toString(16).padStart(2, '0');
  return {
    bg: '#101116',
    primary: '#' + h() + h() + h(),
    secondary: '#' + h() + h() + h(),
    grid: '#30333d',
  };
}