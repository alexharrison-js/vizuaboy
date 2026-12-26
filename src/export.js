import { state, activeAudio } from './state.js';
import { ensureAudio, getOutputStream, play, stop, setOffset, getDuration } from './audio-engine.js';
import { getCanvas as getEngineCanvas } from './visual-engine.js';
import { syncBackgroundPlayback } from './background-media.js';
import { zipStore } from './zip.js';

function diag(msg) {
  console.log('[vizuaboy export]', msg);
  if (typeof window.vizuaboyDiag === 'function') window.vizuaboyDiag('EXPORT: ' + msg);
}

/**
 * Always find the canvas. Direct DOM lookup first, engine lookup second.
 * This fixes the case where visual-engine's internal `canvas` var was never
 * assigned (e.g. initVisual threw before the assignment, or the module was
 * reloaded).
 */
function findCanvas() {
  const direct = document.getElementById('visual');
  if (direct && direct.getContext) return direct;
  const fromEngine = getEngineCanvas && getEngineCanvas();
  if (fromEngine && fromEngine.getContext) return fromEngine;
  return null;
}

export function snapshot() {
  const canvas = findCanvas();
  if (!canvas) {
    diag('snapshot: no canvas found');
    return;
  }
  const a = document.createElement('a');
  a.download = 'vizuaboy-frame.png';
  a.href = canvas.toDataURL('image/png');
  a.click();
}

async function wavBlob() {
  const selected = activeAudio();
  if (!selected.length) return null;

  const bufferSources = selected.filter(s => s.buffer);
  if (!bufferSources.length) {
    diag('wavBlob: no AudioBuffer sources (iOS media element path) — skipping WAV');
    return null;
  }

  const sr = 48000;
  const dur = Math.max(...bufferSources.map(s => s.buffer.duration));
  const len = Math.ceil(dur * sr);
  const channels = 2;
  const off = new OfflineAudioContext(channels, len, sr);

  for (const s of bufferSources) {
    const src = off.createBufferSource();
    const g = off.createGain();
    src.buffer = s.buffer;
    g.gain.value = s.volume;
    src.connect(g);
    g.connect(off.destination);
    src.start();
  }

  const buf = await off.startRendering();
  const frames = buf.length;
  const ab = new ArrayBuffer(44 + frames * channels * 2);
  const v = new DataView(ab);
  const str = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };

  str(0, 'RIFF');
  v.setUint32(4, 36 + frames * channels * 2, true);
  str(8, 'WAVE');
  str(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, channels, true);
  v.setUint32(24, sr, true);
  v.setUint32(28, sr * channels * 2, true);
  v.setUint16(32, channels * 2, true);
  v.setUint16(34, 16, true);
  str(36, 'data');
  v.setUint32(40, frames * channels * 2, true);

  const left = buf.getChannelData(0);
  const right = buf.numberOfChannels > 1 ? buf.getChannelData(1) : left;

  let peak = 0;
  for (let i = 0; i < frames; i++) peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]));
  const norm = peak > 0.98 ? 0.98 / peak : 1;

  let o = 44;
  for (let i = 0; i < frames; i++) {
    for (const x of [left[i] * norm, right[i] * norm]) {
      const z = Math.max(-1, Math.min(1, x));
      v.setInt16(o, z < 0 ? z * 32768 : z * 32767, true);
      o += 2;
    }
  }

  return new Blob([ab], { type: 'audio/wav' });
}

function pickMimeType() {
  const candidates = [
    'video/mp4;codecs=avc1,mp4a.40.2',
    'video/mp4',
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
  ];
  for (const m of candidates) {
    try {
      if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(m)) {
        return m;
      }
    } catch (e) {}
  }
  return null;
}

async function exportWithCaptureStream({ canvas, duration, mime }) {
  diag('using canvas.captureStream path');

  const stream = canvas.captureStream(state.fps);
  if (state.embedAudio) {
    const audioStream = getOutputStream();
    if (audioStream) {
      audioStream.getAudioTracks().forEach(t => stream.addTrack(t));
    }
  }

  const recorder = new MediaRecorder(stream, {
    mimeType: mime,
    videoBitsPerSecond: state.qualityMbps * 1_000_000,
    audioBitsPerSecond: 192_000,
  });

  const chunks = [];
  recorder.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };

  setOffset(0);
  state.phase = 0;
  syncBackgroundPlayback(true, 0);
  if (state.bgMedia?.type === 'video') {
    try { state.bgMedia.el.currentTime = 0; } catch {}
  }

  play();

  await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      if (recorder.state === 'recording') recorder.stop();
    }, Math.min(duration, 600) * 1000);

    recorder.onerror = e => {
      clearTimeout(timeout);
      reject(e.error || Error('Recorder error'));
    };
    recorder.onstop = () => {
      clearTimeout(timeout);
      resolve();
    };

    recorder.start(250);
  });

  stop(true);
  return new Blob(chunks, { type: mime });
}

async function exportWithTrackGenerator({ canvas, duration, mime }) {
  diag('using MediaStreamTrackGenerator + VideoFrame fallback (iOS path)');

  const TS = window.MediaStreamTrackGenerator || window.webkitMediaStreamTrackGenerator;
  const VF = window.VideoFrame || window.webkitVideoFrame;

  if (!TS || !VF) {
    throw Error('MediaStreamTrackGenerator/VideoFrame not available in this browser.');
  }

  const generator = new TS({ kind: 'video' });
  const writer = generator.writable.getWriter();

  const tracks = [generator];
  if (state.embedAudio) {
    const audioStream = getOutputStream();
    if (audioStream) {
      audioStream.getAudioTracks().forEach(t => tracks.push(t));
    }
  }

  const stream = new MediaStream(tracks);

  let recorder;
  try {
    recorder = new MediaRecorder(stream, {
      mimeType: mime,
      videoBitsPerSecond: state.qualityMbps * 1_000_000,
      audioBitsPerSecond: 192_000,
    });
  } catch (err) {
    try { await writer.close(); } catch {}
    throw Error('MediaRecorder could not record the combined stream: ' + (err.message || err));
  }

  const chunks = [];
  recorder.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };

  setOffset(0);
  state.phase = 0;
  syncBackgroundPlayback(true, 0);
  if (state.bgMedia?.type === 'video') {
    try { state.bgMedia.el.currentTime = 0; } catch {}
  }

  const stopped = new Promise((resolve, reject) => {
    recorder.onerror = e => reject(e.error || Error('Recorder error'));
    recorder.onstop = () => resolve();
  });

  recorder.start(250);
  play();

  const startTime = performance.now();
  const frameInterval = 1000 / state.fps;
  const durationMs = duration * 1000;
  let lastFrameTime = -1000;
  let done = false;
  let writtenFrames = 0;

  const renderFrame = async () => {
    if (done) return;

    const elapsed = performance.now() - startTime;

    if (elapsed >= durationMs) {
      done = true;
      diag(`track generator finished: ${writtenFrames} frames written in ${Math.round(elapsed)}ms`);
      try { await writer.close(); } catch {}
      if (recorder.state === 'recording') recorder.stop();
      return;
    }

    if (elapsed - lastFrameTime >= frameInterval - 2) {
      try {
        const frame = new VF(canvas, {
          timestamp: Math.round(elapsed * 1000),
          duration: Math.round(frameInterval * 1000),
          alpha: 'discard',
        });
        await writer.write(frame);
        frame.close();
        writtenFrames++;
        lastFrameTime = elapsed;
        if (writtenFrames % 30 === 0) {
          diag(`frames written: ${writtenFrames} @ ${Math.round(elapsed)}ms`);
        }
      } catch (err) {
        if (writtenFrames % 30 === 0) {
          diag('frame write warning: ' + (err?.message || err));
        }
      }
    }

    requestAnimationFrame(renderFrame);
  };

  requestAnimationFrame(renderFrame);

  await stopped;
  stop(true);

  diag(`recording finished: total frames ${writtenFrames}`);
  return new Blob(chunks, { type: mime });
}

export async function exportBundle() {
  diag('export clicked');

  if (!activeAudio().length) {
    diag('export: no audio loaded');
    return { error: 'Load at least one audio file before exporting' };
  }

  if (state.playing) stop(false);
  ensureAudio();

  const btn = document.getElementById('export');
  const progress = document.getElementById('progress');
  const status = document.getElementById('status');

  if (btn) btn.disabled = true;
  if (progress) {
    progress.style.display = 'block';
    progress.value = 0.05;
  }
  if (status) status.textContent = 'Preparing export…';

  try {
    const canvas = findCanvas();
    if (!canvas) {
      throw Error('Canvas element #visual not found in DOM. Reload the page.');
    }

    diag(`canvas found: ${canvas.width}x${canvas.height}`);

    const duration = Math.max(getDuration(), 0.1);
    diag(`duration=${duration.toFixed(2)}s, fps=${state.fps}, quality=${state.qualityMbps}Mbps`);

    const mime = pickMimeType();
    if (!mime) {
      throw Error('This browser does not support any MediaRecorder video format. Try desktop Chrome or Edge.');
    }
    diag('mime type: ' + mime);

    let videoBlob;
    if (typeof canvas.captureStream === 'function') {
      if (status) status.textContent = 'Recording ' + duration.toFixed(1) + 's…';
      videoBlob = await exportWithCaptureStream({ canvas, duration, mime });
    } else {
      if (status) status.textContent = 'Recording ' + duration.toFixed(1) + 's (iOS mode)…';
      videoBlob = await exportWithTrackGenerator({ canvas, duration, mime });
    }

    if (progress) progress.value = 0.75;
    if (status) status.textContent = 'Packaging export…';

    const ext = mime.startsWith('video/mp4') ? 'mp4' : 'webm';
    const videoFilename = 'vizuaboy-social.' + ext;
    diag(`video blob ready: ${(videoBlob.size / (1024 * 1024)).toFixed(2)} MB → ${videoFilename}`);

    if (!state.includeWav) {
      const a = document.createElement('a');
      const url = URL.createObjectURL(videoBlob);
      a.href = url;
      a.download = videoFilename;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      if (progress) progress.value = 1;
      if (status) status.textContent = 'Export ready · ' + videoFilename;
      diag('export complete: single video file');
      return { ok: true, filename: videoFilename };
    }

    const wav = await wavBlob();
    const files = [
      { name: videoFilename, bytes: await videoBlob.arrayBuffer() },
    ];
    if (wav) files.push({ name: 'vizuaboy-audio-mix.wav', bytes: await wav.arrayBuffer() });

    const zip = zipStore(files);
    const a = document.createElement('a');
    const url = URL.createObjectURL(zip);
    a.href = url;
    a.download = 'vizuaboy-export.zip';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);

    if (progress) progress.value = 1;
    if (status) status.textContent = 'Export ready · vizuaboy-export.zip';
    diag('export complete: ZIP with ' + files.length + ' file(s)');
    return { ok: true, filename: 'vizuaboy-export.zip' };
  } catch (err) {
    const msg = err?.message || String(err);
    if (status) status.textContent = 'Export error: ' + msg;
    console.error('[vizuaboy] export error:', err);
    diag('EXPORT ERROR: ' + msg);
    return { error: msg };
  } finally {
    if (btn) btn.disabled = false;
    setTimeout(() => { if (progress) progress.style.display = 'none'; }, 1500);
  }
}