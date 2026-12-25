export function createAnalysisState() {
  return {
    prevBins: new Float32Array(256),
    flux: new Float32Array(256),
    laneHits: { kick: 0, snare: 0, hat: 0, bass: 0, chord: 0, lead: 0, fx: 0 },
    keys: new Array(12).fill(0),
    peakBins: new Array(128).fill(0),
    history: Array.from({ length: 64 }, () => new Float32Array(256)),
    historyIndex: 0,
  };
}

const BAND_TRIGGERS = {
  kick:  [0, 6],
  snare: [6, 24],
  hat:   [24, 90],
  bass:  [0, 12],
  chord: [12, 64],
  lead:  [40, 140],
  fx:    [90, 256],
};

export function updateAnalysis(frame, st) {
  if (!frame) return st;
  const { bins } = frame;

  for (let i = 0; i < 256; i++) {
    const d = bins[i] - st.prevBins[i];
    st.flux[i] = d > 0 ? d : 0;
    st.prevBins[i] = bins[i];
  }

  for (const [lane, [a, b]] of Object.entries(BAND_TRIGGERS)) {
    let s = 0;
    for (let i = a; i < b; i++) s += st.flux[i];
    s /= (b - a);
    const hit = s > 0.035 ? Math.min(1, s * 8) : 0;
    st.laneHits[lane] = Math.max(st.laneHits[lane] * 0.85, hit);
  }

  const pcs = new Array(12).fill(0);
  for (let i = 8; i < 200; i++) {
    const v = bins[i];
    if (v < 0.25) continue;
    const hz = 40 * Math.pow(2, i / 24);
    const midi = Math.round(69 + 12 * Math.log2(hz / 440));
    pcs[((midi % 12) + 12) % 12] += v;
  }
  const max = Math.max(1e-6, ...pcs);
  for (let i = 0; i < 12; i++) {
    st.keys[i] = Math.max(st.keys[i] * 0.9, pcs[i] / max);
  }

  for (let i = 0; i < 128; i++) {
    const v = bins[i * 2] || 0;
    st.peakBins[i] = Math.max(st.peakBins[i] * 0.94, v);
  }

  st.history[st.historyIndex].set(bins);
  st.historyIndex = (st.historyIndex + 1) % st.history.length;

  return st;
}