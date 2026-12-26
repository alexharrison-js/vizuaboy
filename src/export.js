import { state, activeAudio } from './state.js';
import { ensureAudio, getOutputStream, play, stop, setOffset, getDuration } from './audio-engine.js';
import { getCanvas as getEngineCanvas } from './visual-engine.js';
import { syncBackgroundPlayback } from './background-media.js';
import { zipStore } from './zip.js';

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
  return { blob, mime, ext };
}

/* ─────────────────────────────────────────────────────────────
   SHARE SHEET HELPERS

   iOS requires navigator.share() to be called from a real user gesture
   (a direct tap). If we call it after a long recording has run, iOS may
   reject with NotAllowedError. When that happens we surface a modal
   with a big "SAVE TO PHOTOS" button — the tap on THAT button is the
   fresh gesture we need.
   ───────────────────────────────────────────────────────────── */

function showShareModal(file, onDone) {
  // Remove any existing modal
  const existing = document.getElementById('vizuaboy-share-modal');
  if (existing) existing.remove();

  const modal = document.createElement('div');
  modal.id = 'vizuaboy-share-modal';
  modal.style.cssText = `
    position:fixed;inset:0;z-index:100000;
    background:rgba(0,0,0,0.85);
    display:flex;flex-direction:column;align-items:center;justify-content:center;
    padding:24px;gap:18px;
    font:13px/1.4 ui-monospace,SFMono-Regular,Menlo,monospace;
    color:#f0eee9;
  `;

  const title = document.createElement('div');
  title.textContent = 'VIDEO READY';
  title.style.cssText = 'font-size:16px;font-weight:bold;letter-spacing:.14em;color:#b8f36b;';

  const filename = document.createElement('div');
  filename.textContent = file.name + ' · ' + (file.size / (1024 * 1024)).toFixed(1) + ' MB';
  filename.style.cssText = 'font-size:11px;color:#858994;';

  const info = document.createElement('div');
  info.textContent = 'Tap below to open the iOS share sheet, then choose "Save Video" to write to your Photos library.';
  info.style.cssText = 'max-width:320px;text-align:center;font-size:12px;line-height:1.5;';

  const btn = document.createElement('button');
  btn.textContent = '📷 SAVE TO PHOTOS';
  btn.style.cssText = `
    padding:16px 32px;font-size:15px;font-weight:bold;letter-spacing:.1em;
    background:#ff6047;color:#171717;border:0;border-radius:8px;cursor:pointer;
    min-width:240px;font-family:inherit;
  `;

  const dlBtn = document.createElement('button');
  dlBtn.textContent = '⬇ DOWNLOAD TO FILES INSTEAD';
  dlBtn.style.cssText = `
    padding:12px 24px;font-size:12px;letter-spacing:.08em;
    background:none;color:#d7d7e6;border:1px solid #383b46;border-radius:8px;
    cursor:pointer;font-family:inherit;
  `;

  const closeBtn = document.createElement('button');
  closeBtn.textContent = '✕ Cancel';
  closeBtn.style.cssText = `
    padding:8px 16px;font-size:11px;
    background:none;color:#858994;border:0;cursor:pointer;font-family:inherit;
  `;

  btn.onclick = async () => {
    // Fresh user gesture → share sheet is allowed
    try {
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: file.name });
        modal.remove();
        if (onDone) onDone({ shared: true });
        return;
      }
      // No canShare check possible — just try
      await navigator.share({ files: [file], title: file.name });
      modal.remove();
      if (onDone) onDone({ shared: true });
    } catch (err) {
      if (err && err.name === 'AbortError') {
        diag('share sheet cancelled by user');
        if (onDone) onDone({ cancelled: true });
        return;
      }
      diag('fresh-gesture share still failed: ' + (err?.message || err));
      // Final fallback: download
      triggerDownload(file);
      modal.remove();
      if (onDone) onDone({ downloaded: true });
    }
  };

  dlBtn.onclick = () => {
    triggerDownload(file);
    modal.remove();
    if (onDone) onDone({ downloaded: true });
  };

  closeBtn.onclick = () => {
    modal.remove();
    if (onDone) onDone({ cancelled: true });
  };

  modal.append(title, filename, info, btn, dlBtn, closeBtn);
  document.body.appendChild(modal);
}

function triggerDownload(blobOrFile) {
  const a = document.createElement('a');
  const url = URL.createObjectURL(blobOrFile);
  a.href = url;
  a.download = blobOrFile.name || 'vizuaboy-social.mp4';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

/**
 * SAVE TO PHOTOS: record video + audio, then open the iOS share sheet.
 *
 * Flow:
 *  1. Try navigator.share right after recording finishes.
 *  2. If that fails (gesture timed out), show a modal with a big
 *     "SAVE TO PHOTOS" button. The tap on that button is a fresh gesture
 *     and reliably opens the share sheet on iOS.
 *  3. If share isn't available at all, the modal's "Download to Files"
 *     button lets the user save manually.
 */
export async function exportToPhotos() {
  diag('exportToPhotos clicked');

  if (!activeAudio().length) {
    diag('exportToPhotos: no audio loaded');
    return { error: 'Load at least one audio file before exporting' };
  }

  if (state.playing) stop(false);
  ensureAudio();

  const btn = document.getElementById('savePhotos');
  const progress = document.getElementById('progress');
  const status = document.getElementById('status');

  if (btn) btn.disabled = true;
  if (progress) { progress.style.display = 'block'; progress.value = 0.05; }
  if (status) status.textContent = 'Recording for Photos…';

  try {
    const { blob, ext } = await recordVideo({ preferMP4: true });
    if (progress) progress.value = 0.85;
    if (status) status.textContent = 'Preparing share sheet…';

    const filename = 'vizuaboy-social.' + ext;
    const mime = ext === 'mp4' ? 'video/mp4' : 'video/webm';
    const file = new File([blob], filename, { type: mime });
    diag(`file created: ${filename}, ${(file.size / (1024 * 1024)).toFixed(2)} MB, type=${mime}`);

    // Step 1: try navigator.share right now
    if (typeof navigator.share === 'function') {
      let tried = false;
      let canShareResult = null;

      if (typeof navigator.canShare === 'function') {
        try {
          canShareResult = navigator.canShare({ files: [file] });
          diag('navigator.canShare({files}) = ' + canShareResult);
        } catch (e) {
          diag('canShare threw: ' + (e?.message || e));
        }
      }

      if (canShareResult !== false) {
        tried = true;
        try {
          await navigator.share({
            files: [file],
            title: state.title || 'Vizuaboy',
            text: 'Vizuaboy visualizer export',
          });
          diag('share sheet completed');
          if (status) status.textContent = 'Shared · check Photos or Files';
          if (progress) progress.value = 1;
          return { ok: true, filename, shared: true };
        } catch (err) {
          if (err && err.name === 'AbortError') {
            diag('share sheet cancelled by user');
            if (status) status.textContent = 'Share cancelled';
            if (progress) progress.value = 1;
            return { ok: false, cancelled: true };
          }
          diag('direct share failed: ' + (err?.name || '') + ' ' + (err?.message || err));
          // Fall through to modal
        }
      }

      // Step 2: show modal so the user can tap a fresh gesture
      diag('opening share modal for fresh gesture');
      if (progress) progress.value = 1;
      if (status) status.textContent = 'Tap "SAVE TO PHOTOS" to open the iOS share sheet';
      showShareModal(file, result => {
        if (result.shared) {
          if (status) status.textContent = 'Shared · check Photos or Files';
        } else if (result.downloaded) {
          if (status) status.textContent = 'Saved file · ' + filename + ' (open Files to save to Photos)';
        } else if (result.cancelled) {
          if (status) status.textContent = 'Share cancelled';
        }
      });
      return { ok: true, filename, modal: true };
    }

    // Step 3: no share API at all — modal with download-only
    diag('navigator.share unavailable — showing download-only modal');
    if (progress) progress.value = 1;
    showShareModal(file, result => {
      if (result.downloaded) {
        if (status) status.textContent = 'Saved file · ' + filename + ' (open Files to save to Photos)';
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

/**
 * EXPORT VIDEO + AUDIO: respects state.saveToPhotos.
 * When saveToPhotos is true → delegates to exportToPhotos.
 * When false → ZIP with video + WAV (or single video if includeWav is off).
 */
export async function exportBundle() {
  diag('exportBundle clicked (saveToPhotos=' + state.saveToPhotos + ')');

  if (state.saveToPhotos) {
    return exportToPhotos();
  }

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
    const { blob: videoBlob, ext } = await recordVideo({ preferMP4: false });
    if (progress) progress.value = 0.75;
    if (status) status.textContent = 'Packaging export…';

    const videoFilename = 'vizuaboy-social.' + ext;
    diag(`video blob → ${videoFilename}`);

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