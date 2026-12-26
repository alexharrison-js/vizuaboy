import { state, activeAudio } from './state.js';
import { ensureAudio, getOutputStream, play, stop, setOffset, getDuration } from './audio-engine.js';
import { getCanvas as getEngineCanvas } from './visual-engine.js';
import { syncBackgroundPlayback } from './background-media.js';
import { zipStore } from './zip.js';

/* ─────────────────────────────────────────────────────────────
   EXPORT CACHE — holds the last rendered video (and optional ZIP)
   so tapping SAVE TO PHOTOS again doesn't re-record.
   ───────────────────────────────────────────────────────────── */

const exportCache = {
  file: null,        // File (video blob with name + mime)
  blobUrl: null,     // ObjectURL for the file — needed for inline <video>
  filename: '',
  size: 0,
  duration: 0,
  recordedAt: 0,
  zipBlob: null,     // optional ZIP if includeWav was on
  zipFilename: '',
};

function cacheStatusText() {
  if (!exportCache.file) return 'No cached export';
  const mb = (exportCache.size / (1024 * 1024)).toFixed(1);
  const ago = Math.round((Date.now() - exportCache.recordedAt) / 1000);
  const dur = exportCache.duration.toFixed(1);
  return `${exportCache.filename} · ${mb} MB · ${dur}s · cached ${ago}s ago`;
}

function updateCacheStatusUI() {
  const el = document.getElementById('exportCacheStatus');
  if (el) el.textContent = cacheStatusText();
  const clearBtn = document.getElementById('clearExportCache');
  if (clearBtn) clearBtn.disabled = !exportCache.file;
}

function clearExportCache() {
  if (exportCache.blobUrl) {
    try { URL.revokeObjectURL(exportCache.blobUrl); } catch {}
  }
  exportCache.file = null;
  exportCache.blobUrl = null;
  exportCache.filename = '';
  exportCache.size = 0;
  exportCache.duration = 0;
  exportCache.recordedAt = 0;
  exportCache.zipBlob = null;
  exportCache.zipFilename = '';
  diag('export cache cleared');
  updateCacheStatusUI();
}

function setExportCache(file, duration, zipBlob = null, zipFilename = '') {
  // Revoke old URL
  if (exportCache.blobUrl) {
    try { URL.revokeObjectURL(exportCache.blobUrl); } catch {}
  }
  exportCache.file = file;
  exportCache.blobUrl = URL.createObjectURL(file);
  exportCache.filename = file.name;
  exportCache.size = file.size;
  exportCache.duration = duration;
  exportCache.recordedAt = Date.now();
  exportCache.zipBlob = zipBlob;
  exportCache.zipFilename = zipFilename;
  diag(`export cache set: ${file.name}, ${(file.size / (1024 * 1024)).toFixed(2)} MB, ${duration.toFixed(1)}s`);
  updateCacheStatusUI();
}

export function getExportCacheInfo() {
  return {
    hasCache: !!exportCache.file,
    filename: exportCache.filename,
    size: exportCache.size,
    duration: exportCache.duration,
    recordedAt: exportCache.recordedAt,
  };
}

export function clearCachedExport() {
  clearExportCache();
}

/* ─────────────────────────────────────────────────────────────
   DIAG / CANVAS
   ───────────────────────────────────────────────────────────── */

function diag(msg) {
  console.log('[vizuaboy export]', msg);
  if (typeof window.vizuaboyDiag === 'function') window.vizuaboyDiag('EXPORT: ' + msg);
}

function findCanvas() {
  const direct = document.getElementById('visual');
  if (direct && direct.getContext) return direct;
  const fromEngine = getEngineCanvas && getEngineCanvas();
  if (fromEngine && fromEngine.getContext) return fromEngine;
  return null;
}

export function snapshot() {
  const canvas = findCanvas();
  if (!canvas) { diag('snapshot: no canvas found'); return; }
  const a = document.createElement('a');
  a.download = 'vizuaboy-frame.png';
  a.href = canvas.toDataURL('image/png');
  a.click();
}

/* ─────────────────────────────────────────────────────────────
   WAV ENCODER
   ───────────────────────────────────────────────────────────── */

async function wavBlob() {
  const selected = activeAudio();
  if (!selected.length) return null;

  const bufferSources = selected.filter(s => s.buffer);
  if (!bufferSources.length) {
    diag('wavBlob: no AudioBuffer sources — skipping WAV');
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

/* ─────────────────────────────────────────────────────────────
   RECORDING
   ───────────────────────────────────────────────────────────── */

function pickMimeType(preferMP4 = false) {
  const mp4 = ['video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4'];
  const webm = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
  const order = preferMP4 ? [...mp4, ...webm] : [...webm, ...mp4];

  for (const m of order) {
    try {
      if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(m)) return m;
    } catch (e) {}
  }
  return null;
}

async function exportWithCaptureStream({ canvas, duration, mime }) {
  diag('using canvas.captureStream path');
  const stream = canvas.captureStream(state.fps);
  if (state.embedAudio) {
    const audioStream = getOutputStream();
    if (audioStream) audioStream.getAudioTracks().forEach(t => stream.addTrack(t));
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

    recorder.onerror = e => { clearTimeout(timeout); reject(e.error || Error('Recorder error')); };
    recorder.onstop = () => { clearTimeout(timeout); resolve(); };
    recorder.start(250);
  });

  stop(true);
  return new Blob(chunks, { type: mime });
}

async function exportWithTrackGenerator({ canvas, duration, mime }) {
  diag('using MediaStreamTrackGenerator + VideoFrame fallback (iOS path)');
  const TS = window.MediaStreamTrackGenerator || window.webkitMediaStreamTrackGenerator;
  const VF = window.VideoFrame || window.webkitVideoFrame;

  if (!TS || !VF) throw Error('MediaStreamTrackGenerator/VideoFrame not available in this browser.');

  const generator = new TS({ kind: 'video' });
  const writer = generator.writable.getWriter();

  const tracks = [generator];
  if (state.embedAudio) {
    const audioStream = getOutputStream();
    if (audioStream) audioStream.getAudioTracks().forEach(t => tracks.push(t));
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
        if (writtenFrames % 30 === 0) diag(`frames written: ${writtenFrames} @ ${Math.round(elapsed)}ms`);
      } catch (err) {
        if (writtenFrames % 30 === 0) diag('frame write warning: ' + (err?.message || err));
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

async function recordVideo({ preferMP4 = false } = {}) {
  const canvas = findCanvas();
  if (!canvas) throw Error('Canvas element #visual not found in DOM. Reload the page.');

  const duration = Math.max(getDuration(), 0.1);
  diag(`recording: duration=${duration.toFixed(2)}s, fps=${state.fps}, quality=${state.qualityMbps}Mbps, preferMP4=${preferMP4}`);

  const mime = pickMimeType(preferMP4);
  if (!mime) throw Error('This browser does not support any MediaRecorder video format.');
  diag('mime type: ' + mime);

  const ext = mime.startsWith('video/mp4') ? 'mp4' : 'webm';

  let blob;
  if (typeof canvas.captureStream === 'function') {
    blob = await exportWithCaptureStream({ canvas, duration, mime });
  } else {
    blob = await exportWithTrackGenerator({ canvas, duration, mime });
  }

  diag(`video blob ready: ${(blob.size / (1024 * 1024)).toFixed(2)} MB (.${ext})`);
  return { blob, mime, ext, duration };
}

/* ─────────────────────────────────────────────────────────────
   SHARE MODAL
   ───────────────────────────────────────────────────────────── */

function triggerDownload(blobOrFile) {
  const a = document.createElement('a');
  const url = URL.createObjectURL(blobOrFile);
  a.href = url;
  a.download = blobOrFile.name || 'vizuaboy-social.mp4';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

function showShareModal(file, onDone) {
  const existing = document.getElementById('vizuaboy-share-modal');
  if (existing) existing.remove();

  // Use cached blob URL if it matches this file so modal re-open doesn't
  // create a new URL each time (and doesn't get GC'd between opens).
  const blobUrl = exportCache.file === file && exportCache.blobUrl
    ? exportCache.blobUrl
    : URL.createObjectURL(file);
  const ownsUrl = !(exportCache.file === file && exportCache.blobUrl);

  const modal = document.createElement('div');
  modal.id = 'vizuaboy-share-modal';
  modal.style.cssText = `
    position:fixed;inset:0;z-index:100000;
    background:rgba(0,0,0,0.92);
    display:flex;flex-direction:column;align-items:center;justify-content:flex-start;
    padding:24px 16px;gap:14px;overflow:auto;
    font:13px/1.4 ui-monospace,SFMono-Regular,Menlo,monospace;
    color:#f0eee9;
  `;

  const title = document.createElement('div');
  title.textContent = 'VIDEO READY';
  title.style.cssText = 'font-size:16px;font-weight:bold;letter-spacing:.14em;color:#b8f36b;margin-top:12px;';

  const filename = document.createElement('div');
  filename.textContent = file.name + ' · ' + (file.size / (1024 * 1024)).toFixed(1) + ' MB';
  filename.style.cssText = 'font-size:11px;color:#858994;';

  const video = document.createElement('video');
  video.src = blobUrl;
  video.controls = true;
  video.playsInline = true;
  video.setAttribute('playsinline', '');
  video.style.cssText = 'max-width:min(320px,90vw);max-height:40vh;background:#000;border:1px solid #383b46;border-radius:6px;';

  const hint = document.createElement('div');
  hint.textContent = 'Long-press the video above → "Save Video" to add directly to Photos, OR tap below for the share sheet.';
  hint.style.cssText = 'max-width:340px;text-align:center;font-size:11px;color:#858994;line-height:1.5;';

  const btn = document.createElement('button');
  btn.textContent = '📷 OPEN SHARE SHEET → SAVE VIDEO';
  btn.style.cssText = `
    padding:16px 24px;font-size:14px;font-weight:bold;letter-spacing:.06em;
    background:#ff6047;color:#171717;border:0;border-radius:8px;cursor:pointer;
    min-width:260px;font-family:inherit;
  `;

  const dlBtn = document.createElement('button');
  dlBtn.textContent = '⬇ DOWNLOAD TO FILES INSTEAD';
  dlBtn.style.cssText = `
    padding:12px 24px;font-size:11px;letter-spacing:.08em;
    background:none;color:#d7d7e6;border:1px solid #383b46;border-radius:8px;
    cursor:pointer;font-family:inherit;
  `;

  const closeBtn = document.createElement('button');
  closeBtn.textContent = '✕ Close (keeps video in memory)';
  closeBtn.style.cssText = `
    padding:8px 16px;font-size:11px;
    background:none;color:#858994;border:0;cursor:pointer;font-family:inherit;
  `;

  // Backdrop tap closes the modal but keeps cache
  modal.addEventListener('click', e => {
    if (e.target === modal) {
      modal.remove();
      if (ownsUrl) URL.revokeObjectURL(blobUrl);
      if (onDone) onDone({ cancelled: true });
    }
  });

  btn.onclick = async () => {
    try {
      await navigator.share({ files: [file], title: file.name });
      diag('share sheet from modal completed');
      modal.remove();
      if (ownsUrl) URL.revokeObjectURL(blobUrl);
      if (onDone) onDone({ shared: true });
    } catch (err) {
      if (err && err.name === 'AbortError') {
        diag('share cancelled');
        return;
      }
      diag('modal share failed: ' + (err?.message || err));
    }
  };

  dlBtn.onclick = () => {
    triggerDownload(file);
    modal.remove();
    if (ownsUrl) URL.revokeObjectURL(blobUrl);
    if (onDone) onDone({ downloaded: true });
  };

  closeBtn.onclick = () => {
    modal.remove();
    if (ownsUrl) URL.revokeObjectURL(blobUrl);
    if (onDone) onDone({ cancelled: true });
  };

  modal.append(title, filename, video, hint, btn, dlBtn, closeBtn);
  document.body.appendChild(modal);
}

/* ─────────────────────────────────────────────────────────────
   EXPORT TO PHOTOS — uses cache if present
   ───────────────────────────────────────────────────────────── */

export async function exportToPhotos() {
  diag('exportToPhotos clicked');

  if (!activeAudio().length && !exportCache.file) {
    diag('exportToPhotos: no audio loaded and no cached export');
    return { error: 'Load at least one audio file before exporting' };
  }

  const btn = document.getElementById('savePhotos');
  const progress = document.getElementById('progress');
  const status = document.getElementById('status');

  // CACHE HIT: skip recording, re-open modal/share with the cached file
  if (exportCache.file) {
    diag(`exportToPhotos: cache hit — reusing ${exportCache.filename}`);
    if (status) status.textContent = 'Using cached export — opening share sheet…';
    const file = exportCache.file;

    // Try direct share first (fresh gesture from the button tap)
    if (typeof navigator.share === 'function') {
      diag('cache hit: attempting direct navigator.share');
      try {
        await navigator.share({ files: [file], title: state.title || 'Vizuaboy' });
        diag('cache hit: direct share completed');
        if (status) status.textContent = 'Shared · check Photos';
        return { ok: true, filename: exportCache.filename, shared: true, cached: true };
      } catch (err) {
        if (err && err.name === 'AbortError') {
          diag('cache hit: direct share cancelled');
          if (status) status.textContent = 'Share cancelled · video still cached';
          return { ok: false, cancelled: true, cached: true };
        }
        diag('cache hit: direct share failed: ' + (err?.message || err));
      }
    }

    // Share failed → re-open modal with cached file
    diag('cache hit: opening share modal');
    if (status) status.textContent = 'Tap "OPEN SHARE SHEET" or long-press the video to save';
    showShareModal(file, result => {
      if (result.shared) {
        if (status) status.textContent = 'Shared · check Photos';
      } else if (result.downloaded) {
        if (status) status.textContent = 'Saved file · ' + exportCache.filename;
      } else if (result.cancelled) {
        if (status) status.textContent = 'Share cancelled · video still cached';
      }
    });
    return { ok: true, filename: exportCache.filename, modal: true, cached: true };
  }

  // CACHE MISS: need to record
  if (state.playing) stop(false);
  ensureAudio();

  if (btn) btn.disabled = true;
  if (progress) { progress.style.display = 'block'; progress.value = 0.05; }
  if (status) status.textContent = 'Recording for Photos…';

  try {
    const { blob, ext, duration } = await recordVideo({ preferMP4: true });
    if (progress) progress.value = 0.85;
    if (status) status.textContent = 'Preparing share sheet…';

    const filename = 'vizuaboy-social.' + ext;
    const mime = ext === 'mp4' ? 'video/mp4' : 'video/webm';
    const file = new File([blob], filename, { type: mime });

    // Store in cache so next click doesn't re-record
    setExportCache(file, duration);

    diag(`file created: ${filename}, ${(file.size / (1024 * 1024)).toFixed(2)} MB, type=${mime}`);

    // Try direct share first
    if (typeof navigator.share === 'function') {
      diag('attempting direct navigator.share');
      try {
        await navigator.share({ files: [file], title: state.title || 'Vizuaboy' });
        diag('direct share completed');
        if (status) status.textContent = 'Shared · check Photos';
        if (progress) progress.value = 1;
        return { ok: true, filename, shared: true };
      } catch (err) {
        if (err && err.name === 'AbortError') {
          diag('direct share cancelled by user');
          if (status) status.textContent = 'Share cancelled · video cached';
          if (progress) progress.value = 1;
          return { ok: false, cancelled: true };
        }
        diag('direct share failed: ' + (err?.name || '') + ' — ' + (err?.message || err));
      }
    }

    // Show modal with cached file
    diag('opening share modal');
    if (progress) progress.value = 1;
    if (status) status.textContent = 'Tap "OPEN SHARE SHEET" or long-press the video to save';
    showShareModal(file, result => {
      if (result.shared) {
        if (status) status.textContent = 'Shared · check Photos';
      } else if (result.downloaded) {
        if (status) status.textContent = 'Saved file · ' + filename;
      } else if (result.cancelled) {
        if (status) status.textContent = 'Share cancelled · video cached';
      }
    });
    return { ok: true, filename, modal: true };
  } catch (err) {
    const msg = err?.message || String(err);
    if (status) status.textContent = 'Photos export error: ' + msg;
    console.error('[vizuaboy] photos export error:', err);
    diag('PHOTOS EXPORT ERROR: ' + msg);
    return { error: msg };
  } finally {
    if (btn) btn.disabled = false;
    setTimeout(() => { if (progress) progress.style.display = 'none'; }, 1500);
  }
}

/* ─────────────────────────────────────────────────────────────
   EXPORT BUNDLE — uses cache if present
   ───────────────────────────────────────────────────────────── */

export async function exportBundle() {
  diag('exportBundle clicked (saveToPhotos=' + state.saveToPhotos + ')');

  if (state.saveToPhotos) {
    return exportToPhotos();
  }

  // Cache hit for ZIP path: re-download cached ZIP or re-create from cached video
  if (exportCache.file) {
    diag('exportBundle: cache hit — reusing cached video');
    const file = exportCache.file;

    if (!state.includeWav) {
      // Just re-download the cached video
      triggerDownload(file);
      const status = document.getElementById('status');
      if (status) status.textContent = 'Export ready · ' + file.name + ' (cached)';
      return { ok: true, filename: file.name, cached: true };
    }

    // Rebuild ZIP if we don't have one cached
    if (!exportCache.zipBlob) {
      try {
        const wav = await wavBlob();
        const files = [{ name: file.name, bytes: await file.arrayBuffer() }];
        if (wav) files.push({ name: 'vizuaboy-audio-mix.wav', bytes: await wav.arrayBuffer() });
        exportCache.zipBlob = zipStore(files);
        exportCache.zipFilename = 'vizuaboy-export.zip';
        diag('exportBundle: rebuilt ZIP from cached video');
      } catch (err) {
        diag('exportBundle: ZIP rebuild failed: ' + (err?.message || err));
      }
    }

    if (exportCache.zipBlob) {
      const a = document.createElement('a');
      const url = URL.createObjectURL(exportCache.zipBlob);
      a.href = url;
      a.download = exportCache.zipFilename;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      const status = document.getElementById('status');
      if (status) status.textContent = 'Export ready · ' + exportCache.zipFilename + ' (cached)';
      diag('exportBundle: cached ZIP downloaded');
      return { ok: true, filename: exportCache.zipFilename, cached: true };
    }
  }

  // Cache miss: record fresh
  if (!activeAudio().length) {
    diag('exportBundle: no audio loaded');
    return { error: 'Load at least one audio file before exporting' };
  }

  if (state.playing) stop(false);
  ensureAudio();

  const btn = document.getElementById('export');
  const progress = document.getElementById('progress');
  const status = document.getElementById('status');

  if (btn) btn.disabled = true;
  if (progress) { progress.style.display = 'block'; progress.value = 0.05; }
  if (status) status.textContent = 'Preparing export…';

  try {
    const { blob: videoBlob, ext, duration } = await recordVideo({ preferMP4: false });
    if (progress) progress.value = 0.75;
    if (status) status.textContent = 'Packaging export…';

    const videoFilename = 'vizuaboy-social.' + ext;
    const videoFile = new File([videoBlob], videoFilename, { type: videoBlob.type || 'video/mp4' });
    diag(`video blob → ${videoFilename}`);

    if (!state.includeWav) {
      setExportCache(videoFile, duration);
      triggerDownload(videoFile);
      if (progress) progress.value = 1;
      if (status) status.textContent = 'Export ready · ' + videoFilename;
      diag('export complete: single video file');
      return { ok: true, filename: videoFilename };
    }

    const wav = await wavBlob();
    const files = [{ name: videoFilename, bytes: await videoBlob.arrayBuffer() }];
    if (wav) files.push({ name: 'vizuaboy-audio-mix.wav', bytes: await wav.arrayBuffer() });

    const zip = zipStore(files);
    setExportCache(videoFile, duration, zip, 'vizuaboy-export.zip');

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