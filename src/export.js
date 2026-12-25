import { state, activeAudio } from './state.js';
import { ensureAudio, getOutputStream, play, stop, setOffset, getDuration } from './audio-engine.js';
import { getCanvas } from './visual-engine.js';
import { syncBackgroundPlayback } from './background-media.js';
import { zipStore } from './zip.js';

export function snapshot() {
  const canvas = getCanvas();
  const a = document.createElement('a');
  a.download = 'vizuaboy-frame.png';
  a.href = canvas.toDataURL('image/png');
  a.click();
}

async function wavBlob() {
  const selected = activeAudio();
  if (!selected.length) return null;

  const sr = 48000;
  const dur = Math.max(...selected.map(s => s.buffer.duration));
  const len = Math.ceil(dur * sr);
  const channels = 2;
  const off = new OfflineAudioContext(channels, len, sr);

  for (const s of selected) {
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

export async function exportBundle() {
  if (!activeAudio().length) {
    return { error: 'Load at least one audio file before exporting' };
  }

  if (state.playing) stop(false);
  ensureAudio();

  const btn = document.getElementById('export');
  const progress = document.getElementById('progress');
  const status = document.getElementById('status');

  btn.disabled = true;
  progress.style.display = 'block';
  progress.value = 0.05;
  status.textContent = 'Preparing export…';

  try {
    const duration = Math.max(getDuration(), 0.1);

    // Build video stream from canvas at chosen fps
    const canvas = getCanvas();
    const stream = canvas.captureStream(state.fps);

    // Attach live audio destination stream
    if (state.embedAudio) {
      const audioStream = getOutputStream();
      audioStream.getAudioTracks().forEach(t => stream.addTrack(t));
    }

    const mime = [
      'video/webm;codecs=vp9,opus',
      'video/webm;codecs=vp8,opus',
      'video/webm',
    ].find(m => MediaRecorder.isTypeSupported(m));

    if (!mime) throw Error('This browser does not support WebM recording. Try desktop Chrome or Edge.');

    const recorder = new MediaRecorder(stream, {
      mimeType: mime,
      videoBitsPerSecond: state.qualityMbps * 1_000_000,
      audioBitsPerSecond: 192_000,
    });

    const chunks = [];
    recorder.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };

    const prevOffset = 0;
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
    setOffset(prevOffset);

    progress.value = 0.75;
    status.textContent = 'Packaging export…';

    const videoBlob = new Blob(chunks, { type: mime });

    // If user only wants single social file (no WAV), download the WebM directly
    if (!state.includeWav) {
      const a = document.createElement('a');
      const url = URL.createObjectURL(videoBlob);
      a.href = url;
      a.download = 'vizuaboy-social.webm';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      progress.value = 1;
      status.textContent = 'Export ready · vizuaboy-social.webm';
      return { ok: true, filename: 'vizuaboy-social.webm' };
    }

    // Otherwise package video + WAV into ZIP
    const wav = await wavBlob();
    const files = [
      { name: 'vizuaboy-social.webm', bytes: await videoBlob.arrayBuffer() },
    ];
    if (wav) files.push({ name: 'vizuaboy-audio-mix.wav', bytes: await wav.arrayBuffer() });

    const zip = zipStore(files);
    const a = document.createElement('a');
    const url = URL.createObjectURL(zip);
    a.href = url;
    a.download = 'vizuaboy-export.zip';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);

    progress.value = 1;
    status.textContent = 'Export ready · vizuaboy-export.zip';
    return { ok: true, filename: 'vizuaboy-export.zip' };
  } catch (err) {
    status.textContent = 'Export error: ' + err.message;
    return { error: err.message };
  } finally {
    btn.disabled = false;
    setTimeout(() => { progress.style.display = 'none'; }, 1500);
  }
}