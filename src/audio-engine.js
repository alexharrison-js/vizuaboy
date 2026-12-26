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
 * Synchronously resume the AudioContext. Call this INSIDE a user gesture
 * (change handler, click handler) BEFORE any await. On iOS Safari/Chrome
 * this is what unlocks Web Audio for decoding and playback.
 */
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

/**
 * Decode an ArrayBuffer using decodeAudioData with a 45s timeout.
 * If it fails or hangs, reject with a descriptive error so the caller can
 * fall back to the <audio> element decoder on iOS.
 */
function decodeWithAudioContext(arrayBuffer) {
  ensureAudio();

  return new Promise((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        reject(Error('decodeAudioData timed out after 45s'));
      }
    }, 45000);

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

/**
 * Fallback decoder for iOS: use an <audio> element to let AVFoundation decode
 * the file, then capture it through a MediaElementAudioSourceNode into an
 * OfflineAudioContext (or real-time capture) to obtain an AudioBuffer.
 */
function decodeWithAudioElement(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const audio = document.createElement('audio');
    audio.preload = 'auto';
    audio.muted = true;
    audio.crossOrigin = 'anonymous';
    audio.src = url;

    let settled = false;
    const cleanup = () => {
      try { audio.pause(); } catch {}
      try { audio.removeAttribute('src'); audio.load(); } catch {}
      URL.revokeObjectURL(url);
    };

    const fail = err => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(err instanceof Error ? err : Error(String(err || 'audio element decode failed')));
    };

    const timeout = setTimeout(() => fail(Error('audio element load timed out')), 20000);

    audio.onerror = () => {
      clearTimeout(timeout);
      const code = audio.error?.code;
      const msg = audio.error?.message || ('code ' + code);
      fail(Error('audio element error: ' + msg));
    };

    audio.onloadedmetadata = () => {
      clearTimeout(timeout);
      const duration = audio.duration;
      if (!isFinite(duration) || duration <= 0) {
        fail(Error('invalid audio duration'));
        return;
      }

      // Use real-time capture via MediaElementSource + MediaStreamDestination
      // Because OfflineAudioContext can't render a MediaElementSource on iOS,
      // we capture in real time. For very long files this is slow, so we cap
      // it at 5 minutes and warn.
      if (duration > 300) {
        fail(Error(`file is too long (${Math.round(duration)}s) for iOS fallback decoder. Try a shorter clip or convert to MP3.`));
        return;
      }

      try {
        ensureAudio();
        const src = ctx.createMediaElementSource(audio);
        const sampleRate = ctx.sampleRate;
        const length = Math.ceil(duration * sampleRate);
        const buffer = ctx.createBuffer(2, length, sampleRate);
        const L = buffer.getChannelData(0);
        const R = buffer.getChannelData(1);

        // Real-time capture using ScriptProcessor (deprecated but works on iOS)
        // We write chunks from the media element into our buffer as it plays.
        const proc = ctx.createScriptProcessor(4096, 2, 2);
        let written = 0;
        proc.onaudioprocess = ev => {
          const inL = ev.inputBuffer.getChannelData(0);
          const inR = ev.inputBuffer.numberOfChannels > 1
            ? ev.inputBuffer.getChannelData(1)
            : inL;
          const n = Math.min(inL.length, length - written);
          if (n <= 0) return;
          for (let i = 0; i < n; i++) {
            L[written + i] = inL[i];
            R[written + i] = inR[i];
          }
          written += n;
        };

        src.connect(proc);
        proc.connect(ctx.destination);

        audio.currentTime = 0;
        audio.play().then(() => {
          // Wait for playback to finish or 300s cap
          const finish = () => {
            clearTimeout(timeout);
            settled = true;
            try { proc.disconnect(); } catch {}
            try { src.disconnect(); } catch {}
            // Trim buffer to written length
            const trimmed = ctx.createBuffer(2, Math.max(1, written), sampleRate);
            trimmed.copyToChannel(L.subarray(0, written), 0);
            trimmed.copyToChannel(R.subarray(0, written), 1);
            cleanup();
            resolve(trimmed);
          };
          const capTimeout = setTimeout(finish, Math.min(duration * 1000 + 2000, 302000));
          audio.onended = () => { clearTimeout(capTimeout); finish(); };
        }).catch(err => {
          fail(Error('audio element play failed: ' + (err.message || err)));
        });
      } catch (err) {
        fail(err);
      }
    };

    audio.load();
  });
}

/**
 * Public decode: tries decodeAudioData first; on iOS, if it fails, tries the
 * <audio> element fallback. Always gives a clear error if both fail.
 */
export async function decodeAudioFromArrayBuffer(arrayBuffer, originalFile = null) {
  unlockAudio();

  try {
    return await decodeWithAudioContext(arrayBuffer);
  } catch (primaryErr) {
    console.warn('[vizuaboy] decodeAudioData failed:', primaryErr);

    // Try fallback if we have the original File (iOS AVFoundation path)
    if (originalFile) {
      try {
        const buf = await decodeWithAudioElement(originalFile);
        console.log('[vizuaboy] fallback decoder succeeded:', buf.duration.toFixed(2) + 's');
        return buf;
      } catch (fallbackErr) {
        console.warn('[vizuaboy] fallback decoder failed:', fallbackErr);
        throw Error(
          `Decode failed. Primary: ${primaryErr.message || primaryErr}. ` +
          `Fallback: ${fallbackErr.message || fallbackErr}. ` +
          `Try WAV or MP3.`
        );
      }
    }

    throw Error(
      `Decode failed: ${primaryErr.message || primaryErr}. ` +
      `Try WAV, MP3, or M4A. On iPhone, convert M4A/MP3 to WAV if decoding fails.`
    );
  }
}

export async function decodeAudioFile(file) {
  const ab = await file.arrayBuffer();
  return decodeAudioFromArrayBuffer(ab, file);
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

  unlockAudio();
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