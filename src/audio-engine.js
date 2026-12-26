import { state, activeAudio } from './state.js';

let ctx = null, master = null, dest = null, mixAnalyser = null;
let startTime = 0, offset = 0;

const IS_IOS = /iPad|iPhone|iPod/.test(navigator.userAgent) ||
               (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

export function isIOS() { return IS_IOS; }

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

export function unlockAudio() {
  try {
    ensureAudio();
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
  } catch (err) {
    console.warn('[vizuaboy] unlockAudio failed:', err);
  }
}

function diag(msg) {
  if (typeof window.vizuaboyDiag === 'function') window.vizuaboyDiag(msg);
  else console.log('[vizuaboy]', msg);
}

/* ─────────────────────────────────────────────────────────────
   MEDIA ELEMENT SOURCE

   IMPORTANT:
   - For pure audio files on iOS (asVideo: false): el.muted = false, but
     the element plays in the Web Audio graph (no direct speaker output).
   - For video files (asVideo: true): DO NOT set el.muted = true on this
     element. In WebKit, muting a media element disconnects its audio
     from createMediaElementSource and the analyser gets silence. Instead
     leave muted = false and let MediaElementSource take over output.
     The element still produces audio through Web Audio, and its own
     speaker output is suppressed by the spec.
   ───────────────────────────────────────────────────────────── */

export function addMediaElementSource(name, file, { asVideo = false } = {}) {
  ensureAudio();

  const url = URL.createObjectURL(file);

  const el = asVideo ? document.createElement('video') : document.createElement('audio');
  el.src = url;
  el.preload = 'auto';
  el.crossOrigin = 'anonymous';
  el.playsInline = true;
  el.setAttribute('playsinline', '');
  el.setAttribute('webkit-playsinline', '');

  // CRITICAL: never mute the audio-source element. Muting disconnects its
  // audio from the Web Audio graph in WebKit.
  el.muted = false;
  el.volume = 1;

  // For video elements, we discard the picture (never attach to DOM) but
  // let audio flow through MediaElementAudioSourceNode.
  if (asVideo) {
    el.style.display = 'none';
  }

  let mediaSource;
  try {
    mediaSource = ctx.createMediaElementSource(el);
  } catch (err) {
    URL.revokeObjectURL(url);
    throw Error('createMediaElementSource failed: ' + (err.message || err));
  }

  const an = ctx.createAnalyser();
  an.fftSize = 4096;
  an.smoothingTimeConstant = 0.78;

  const gain = ctx.createGain();
  gain.gain.value = 1;

  mediaSource.connect(an);
  an.connect(gain);
  gain.connect(master);
  gain.connect(mixAnalyser);

  const s = {
    id: crypto.randomUUID(),
    name,
    kind: 'audio',
    buffer: null,
    audioEl: el,
    mediaSource,
    url,
    duration: 0,
    volume: 1,
    muted: false,
    fromVideo: asVideo,
    _analyser: an,
    _gain: gain,
    _node: null,
  };

  state.sources.push(s);
  diag(`media element source attached: ${name}${asVideo ? ' (from video)' : ''} — muted=${el.muted}`);
  return s;
}

/* ─────────────────────────────────────────────────────────────
   NON-iOS PATH: decodeAudioData for pure audio files
   ───────────────────────────────────────────────────────────── */

function decodeWithAudioContext(arrayBuffer) {
  ensureAudio();

  return new Promise((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        reject(Error('decodeAudioData timed out after 30s'));
      }
    }, 30000);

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
      const copy = arrayBuffer.slice(0);
      const p = ctx.decodeAudioData(copy, done, fail);
      if (p && typeof p.then === 'function') p.then(done, fail);
    } catch (err) {
      fail(err);
    }
  });
}

export async function decodeAudioFromArrayBuffer(arrayBuffer) {
  unlockAudio();
  return decodeWithAudioContext(arrayBuffer);
}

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
    fromVideo: false,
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
  if (s.audioEl) { try { s.audioEl.pause(); } catch {} }
  if (s.url) { try { URL.revokeObjectURL(s.url); } catch {} }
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
  // Don't touch el.muted — we route via Web Audio only
}

export function play() {
  const audio = activeAudio();
  if (!audio.length) return false;

  unlockAudio();
  stop(false);

  for (const s of audio) {
    if (s.audioEl) {
      // Ensure the element is unmuted and unmuted volume is 1 so its audio
      // flows into MediaElementAudioSourceNode
      try { s.audioEl.muted = false; } catch {}
      try { s.audioEl.volume = 1; } catch {}
      try { s.audioEl.currentTime = Math.min(offset, s.audioEl.duration || 0); } catch {}

      const playPromise = s.audioEl.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(err => {
          diag(`play() rejected for ${s.name}: ${err?.message || err}`);
        });
      }
      diag(`playing media element: ${s.name} (muted=${s.audioEl.muted}, vol=${s.audioEl.volume})`);
    } else if (s.buffer) {
      const src = ctx.createBufferSource();
      src.buffer = s.buffer;
      src.connect(s._analyser);
      src.start(0, Math.min(offset, s.buffer.duration));
      s._node = src;
    }
  }

  startTime = ctx.currentTime;
  state.playing = true;
  return true;
}

export function stop(reset = true) {
  for (const s of state.sources) {
    if (s.audioEl) {
      try { s.audioEl.pause(); } catch {}
    }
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
  if (!state.playing) return offset;
  for (const s of activeAudio()) {
    if (s.audioEl && !isNaN(s.audioEl.currentTime)) return s.audioEl.currentTime;
  }
  return ctx ? offset + (ctx.currentTime - startTime) : offset;
}

export function setOffset(t) {
  offset = Math.max(0, t);
  for (const s of activeAudio()) {
    if (s.audioEl) {
      try { s.audioEl.currentTime = t; } catch {}
    }
  }
}

export function getDuration() {
  let max = 0;
  for (const s of activeAudio()) {
    if (s.buffer) max = Math.max(max, s.buffer.duration);
    else if (s.audioEl && isFinite(s.audioEl.duration)) max = Math.max(max, s.audioEl.duration);
    else if (s.duration) max = Math.max(max, s.duration);
  }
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

  if (!s) return null;

  if (s.buffer) {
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

  const an = s._analyser;
  if (!an) return null;
  const time = new Uint8Array(an.fftSize);
  an.getByteTimeDomainData(time);
  const half = Math.floor(time.length / 2);
  const l = new Float32Array(half);
  const r = new Float32Array(half);
  for (let i = 0; i < half; i++) {
    l[i] = (time[i * 2] - 128) / 128;
    r[i] = (time[i * 2 + 1] - 128) / 128;
  }
  return { l, r, corr: 0, width: 0, bal: 0 };
}