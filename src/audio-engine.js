import { state, activeAudio } from './state.js';

let ctx = null, master = null, dest = null, mixAnalyser = null;
let startTime = 0, offset = 0;

export function ensureAudio() {
  if (ctx) return ctx;

  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) throw Error('Web Audio API unavailable in this browser');

  ctx = new AC();

  master = ctx.createGain();
  master.connect(ctx.destination);

  dest = ctx.createMediaStreamDestination();
  master.connect(dest);

  mixAnalyser = ctx.createAnalyser();
  mixAnalyser.fftSize = 4096;
  mixAnalyser.smoothingTimeConstant = 0.78;

  return ctx;
}

export function getContext() { return ctx; }
export function getOutputStream() { return dest ? dest.stream : null; }

/**
 * Decode an ArrayBuffer that's already in memory.
 * This is what ui.js calls after reading the file with progress.
 * Wraps decodeAudioData with better error messages for large files.
 */
export async function decodeAudioFromArrayBuffer(arrayBuffer) {
  ensureAudio();

  if (ctx.state === 'suspended') {
    try { await ctx.resume(); } catch {}
  }

  // WebKit requires the buffer NOT be a SharedArrayBuffer and be transferable.
  // Slice to a plain copy to be safe — this is a no-op for a regular ArrayBuffer
  // but avoids "detached buffer" issues after previous decode attempts.
  const copy = arrayBuffer.slice(0);

  return new Promise((resolve, reject) => {
    let settled = false;

    // Some iOS versions fire neither resolve nor reject for very large files.
    // We add a very long safety timer (120s) that gives a clear error if hung.
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        reject(Error(
          'decode timed out after 120 seconds. ' +
          'The file may be too large for this device — try a smaller WAV or convert to MP3.'
        ));
      }
    }, 120000);

    const done = buf => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(buf);
    };
    const fail = err => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(err instanceof Error ? err : Error(String(err || 'decode failed')));
    };

    try {
      // Try the Promise-returning form first (modern browsers)
      const p = ctx.decodeAudioData(copy, done, fail);
      if (p && typeof p.then === 'function') {
        p.then(done, fail);
      }
    } catch (err) {
      fail(err);
    }
  });
}

/**
 * Legacy: decode directly from a File. Used by export if needed.
 */
export async function decodeAudioFile(file) {
  const ab = await file.arrayBuffer();
  return decodeAudioFromArrayBuffer(ab);
}

export function addAudioBuffer(name, buffer) {
  ensureAudio();

  const s = {
    id: crypto.randomUUID(),
    name,
    kind: 'audio',
    buffer,
    volume: 1,
    muted: false,
  };

  const an = ctx.createAnalyser();
  an.fftSize = 4096;
  an.smoothingTimeConstant = 0.78;

  const gain = ctx.createGain();
  gain.gain.value = 1;

  an.connect(gain);
  gain.connect(master);
  gain.connect(mixAnalyser);

  s._analyser = an;
  s._gain = gain;
  s._node = null;

  state.sources.push(s);

  console.log(
    '[vizuaboy] added audio:',
    name,
    buffer.duration.toFixed(2) + 's',
    buffer.numberOfChannels + 'ch'
  );

  return s;
}

export function removeSource(id) {
  const i = state.sources.findIndex(s => s.id === id);
  if (i < 0) return;

  const s = state.sources[i];

  if (s._node) { try { s._node.stop(); } catch {} }
  if (s._gain) { try { s._gain.disconnect(); } catch {} }

  state.sources.splice(i, 1);
}

export function setSourceVolume(id, v) {
  const s = state.sources.find(x => x.id === id);
  if (!s || !s._gain) return;
  s.volume = v;
  s._gain.gain.value = s.muted ? 0 : v;
}

export function setSourceMuted(id, muted) {
  const s = state.sources.find(x => x.id === id);
  if (!s || !s._gain) return;
  s.muted = muted;
  s._gain.gain.value = muted ? 0 : s.volume;
}

export function play() {
  if (!activeAudio().length) return false;

  ensureAudio();
  ctx.resume();
  stop(false);

  for (const s of activeAudio()) {
    const src = ctx.createBufferSource();
    src.buffer = s.buffer;
    src.connect(s._analyser);
    src.start(0, Math.min(offset, s.buffer.duration));
    s._node = src;
  }

  startTime = ctx.currentTime;
  state.playing = true;
  return true;
}

export function stop(reset = true) {
  for (const s of state.sources) {
    if (s._node) {
      try { s._node.stop(); } catch {}
      s._node = null;
    }
  }

  if (state.playing && ctx) offset += ctx.currentTime - startTime;

  state.playing = false;
  if (reset) offset = 0;
}

export function getTime() {
  return state.playing && ctx ? offset + (ctx.currentTime - startTime) : offset;
}

export function setOffset(t) { offset = Math.max(0, t); }

export function getDuration() {
  let max = 0;
  for (const s of activeAudio()) max = Math.max(max, s.buffer.duration);
  return max;
}

export function getAnalysis(sourceId = 'mix') {
  const an = sourceId === 'mix'
    ? mixAnalyser
    : (state.sources.find(s => s.id === sourceId) || {})._analyser;

  if (!an) return null;

  const n = an.frequencyBinCount;
  const freq = new Uint8Array(n);
  const time = new Uint8Array(an.fftSize);

  an.getByteFrequencyData(freq);
  an.getByteTimeDomainData(time);

  const bins = new Float32Array(256);

  for (let i = 0; i < 256; i++) {
    const idx = Math.min(n - 1, Math.floor(Math.pow(i / 255, 1.65) * (n - 1)));
    let v = 0;
    for (let j = 0; j < 3; j++) v += freq[Math.min(n - 1, idx + j)] || 0;
    bins[i] = v / 765;
  }

  let rms = 0;
  for (const x of time) {
    const v = (x - 128) / 128;
    rms += v * v;
  }
  rms = Math.sqrt(rms / Math.max(1, time.length));

  let low = 0, mid = 0, high = 0;
  for (let i = 1; i < n; i++) {
    if (i < 20) low += freq[i];
    else if (i < 180) mid += freq[i];
    else high += freq[i];
  }

  return {
    bins,
    time,
    rms,
    low: low / (19 * 255),
    mid: mid / (160 * 255),
    high: high / Math.max(1, (n - 180) * 255),
  };
}

export function stereoFrame(sourceId = 'mix') {
  const s = sourceId === 'mix'
    ? activeAudio()[0]
    : state.sources.find(x => x.id === sourceId);

  if (!s || !s.buffer) return null;

  const buf = s.buffer;
  const L = buf.getChannelData(0);
  const R = buf.numberOfChannels > 1 ? buf.getChannelData(1) : L;
  const sr = buf.sampleRate;
  const t = getTime();
  const i = Math.floor(t * sr);
  const win = 2048;

  const l = L.subarray(i, i + win);
  const r = R.subarray(i, i + win);

  if (l.length < 16) return null;

  let sum = 0, diff = 0, lE = 0, rE = 0;

  for (let k = 0; k < l.length; k++) {
    sum += l[k] * r[k];
    diff += Math.abs(l[k] - r[k]);
    lE += l[k] * l[k];
    rE += r[k] * r[k];
  }

  const corr = sum / Math.max(1e-6, Math.sqrt(lE * rE));
  const width = diff / Math.max(1e-6, l.length);
  const bal = (rE - lE) / Math.max(1e-6, rE + lE);

  return { l, r, corr, width, bal };
}