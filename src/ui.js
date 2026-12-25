import { state } from './state.js';
import { PALETTES, randomPalette } from './palette.js';
import {
  decodeAudioFromArrayBuffer,
  addAudioBuffer,
  removeSource,
  setSourceVolume,
  setSourceMuted,
  play,
  stop,
  ensureAudio,
} from './audio-engine.js';
import { parseMidi, getBpm } from './midi.js';
import { resize } from './visual-engine.js';
import { exportBundle, snapshot } from './export.js';
import { loadBackgroundFile, clearBackground } from './background-media.js';

const $ = id => document.getElementById(id);

/* ─────────────────────────────────────────────────────────────
   STATUS / DIAGNOSTIC
   ───────────────────────────────────────────────────────────── */

function diag(msg) {
  console.log('[vizuaboy]', msg);
  const diagEl = document.getElementById('boot-diag');
  if (diagEl) {
    const line = `[${new Date().toISOString().slice(11, 19)}] ${msg}`;
    const prev = diagEl.dataset.lines ? diagEl.dataset.lines.split('\n') : [];
    prev.push(line);
    // keep last 20 lines
    while (prev.length > 20) prev.shift();
    diagEl.dataset.lines = prev.join('\n');
    diagEl.textContent = prev.join('\n');
    diagEl.style.display = 'block';
  }
}

export function setStatus(s) {
  const el = $('status');
  if (el) el.textContent = s;
}

export function showError(msg) {
  console.error('[vizuaboy] ERROR:', msg);
  diag('ERROR: ' + msg);
  const banner = $('errorBanner');
  const text = $('errorBannerText');
  if (banner && text) {
    text.textContent = msg;
    banner.style.display = 'flex';
  }
}

export function hideError() {
  const banner = $('errorBanner');
  if (banner) banner.style.display = 'none';
}

export function showUploadProgress(visible, label, pct, mode) {
  const wrap = $('uploadProgressWrap');
  const fill = $('uploadProgressFill');
  const lbl = $('uploadProgressLabel');
  if (!wrap || !fill || !lbl) return;

  if (!visible) {
    wrap.style.display = 'none';
    return;
  }

  wrap.style.display = 'block';
  fill.style.width = Math.max(0, Math.min(100, pct)) + '%';
  lbl.textContent = label || '';
  lbl.className = 'upload-progress-label' + (mode ? ' ' + mode : '');
}

/* ─────────────────────────────────────────────────────────────
   HELPERS
   ───────────────────────────────────────────────────────────── */

const AUDIO_EXTS = ['wav', 'aif', 'aiff', 'mp3', 'm4a', 'ogg', 'oga', 'flac', 'aac', 'opus', 'webm', 'weba'];
const MIDI_EXTS = ['mid', 'midi'];
const IMAGE_EXTS = ['png', 'jpg', 'jpeg', 'webp', 'gif', 'avif', 'bmp'];
const VIDEO_EXTS = ['mp4', 'webm', 'mov', 'm4v', 'ogv', 'mkv'];

function extOf(name) {
  const i = name.lastIndexOf('.');
  return i >= 0 ? name.slice(i + 1).toLowerCase() : '';
}

function fmtBytes(n) {
  if (n < 1024) return n + ' B';
  if (n < 1024 * 1024) return (n / 1024).toFixed(1) + ' KB';
  return (n / (1024 * 1024)).toFixed(1) + ' MB';
}

/**
 * Read a File into an ArrayBuffer using FileReader with byte-range progress.
 * On iOS, this is much more reliable than file.arrayBuffer() for large files
 * because it doesn't block the main thread and gives us per-chunk progress.
 */
function readFileWithProgress(file, onProgress) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onprogress = e => {
      if (e.lengthComputable && onProgress) {
        onProgress(e.loaded / e.total);
      }
    };
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error || Error('FileReader failed'));
    reader.onabort = () => reject(Error('File read aborted'));
    try {
      reader.readAsArrayBuffer(file);
    } catch (err) {
      reject(err);
    }
  });
}

/**
 * Pre-flight estimate: how big is the decoded audio going to be?
 * A WAV is roughly sampleRate * channels * 2 bytes per second (16-bit).
 * For encoded formats (mp3/m4a) we guess conservatively.
 */
function estimateDecodedBytes(file) {
  const mb = file.size / (1024 * 1024);
  const ext = extOf(file.name);
  if (ext === 'wav' || ext === 'aif' || ext === 'aiff') {
    // PCM at 16-bit stereo 48kHz ≈ 192 KB/sec. So a 70MB WAV ≈ 6 minutes.
    // Decoded float32 stereo 48kHz = 384 KB/sec → roughly 2× the file size.
    return mb * 2.2 * 1024 * 1024;
  }
  // compressed: assume ~10× expansion worst case (short mp3 → long float buffer)
  return mb * 10 * 1024 * 1024;
}

/* ─────────────────────────────────────────────────────────────
   AUDIO / MIDI LOADING WITH PROGRESS + ERRORS
   ───────────────────────────────────────────────────────────── */

async function loadFiles(fileList) {
  const files = [...(fileList || [])];
  hideError();

  if (!files.length) {
    setStatus('No files selected');
    return;
  }

  diag(`loadFiles called with ${files.length} file(s): ${files.map(f => `${f.name} (${fmtBytes(f.size)})`).join(', ')}`);

  const total = files.length;
  let okCount = 0;
  const errors = [];

  try {
    ensureAudio();
  } catch (err) {
    showError('Audio engine unavailable: ' + (err.message || err));
    return;
  }

  showUploadProgress(true, `0 / ${total} — preparing…`, 0, '');

  for (let idx = 0; idx < total; idx++) {
    const f = files[idx];
    const ext = extOf(f.name);
    const isMidi = MIDI_EXTS.includes(ext);
    const isAudio = f.type.startsWith('audio/') || AUDIO_EXTS.includes(ext);

    const basePct = (idx / total) * 100;
    const stepPct = (1 / total) * 100;

    const setStep = (sub, label, mode) => {
      showUploadProgress(true, label, basePct + sub * stepPct, mode);
    };

    try {
      if (isMidi) {
        diag(`[${idx + 1}/${total}] reading MIDI ${f.name}`);
        setStep(0.1, `[${idx + 1}/${total}] Reading MIDI: ${f.name}`, '');

        const buf = await readFileWithProgress(f, frac => {
          setStep(0.1 + frac * 0.4, `[${idx + 1}/${total}] Reading MIDI: ${Math.round(frac * 100)}%`, '');
        });

        setStep(0.5, `[${idx + 1}/${total}] Parsing MIDI: ${f.name}`, '');

        parseMidi(buf, f.name);
        okCount++;

        setStep(1, `[${idx + 1}/${total}] MIDI loaded: ${f.name}`, 'done');
        setStatus('MIDI loaded: ' + f.name + ' (' + fmtBytes(f.size) + ')');
        diag(`MIDI loaded: ${f.name}`);
        continue;
      }

      if (isAudio) {
        const sizeMB = f.size / (1024 * 1024);
        diag(`[${idx + 1}/${total}] audio ${f.name} (${fmtBytes(f.size)})`);

        // Warn on very large files — iOS may run out of memory decoding
        const estDecoded = estimateDecodedBytes(f);
        if (estDecoded > 400 * 1024 * 1024) {
          diag(`WARNING: decoded size estimated ~${(estDecoded / (1024 * 1024)).toFixed(0)} MB. iOS may fail or take a long time.`);
        }

        setStep(0.05, `[${idx + 1}/${total}] Reading ${f.name} (${fmtBytes(f.size)})`, '');

        // 1. Read file with real byte-level progress
        const arrayBuffer = await readFileWithProgress(f, frac => {
          const pct = Math.round(frac * 100);
          setStep(0.05 + frac * 0.35,
            `[${idx + 1}/${total}] Reading ${f.name}: ${pct}% (${fmtBytes(Math.round(f.size * frac))} / ${fmtBytes(f.size)})`,
            '');
          if (pct % 25 === 0) diag(`read progress: ${pct}%`);
        });

        diag(`read complete: ${fmtBytes(arrayBuffer.byteLength)}`);

        // 2. Decode with progress hint — decodeAudioData is synchronous-ish
        //    on the main thread; we yield to let the progress bar repaint first
        setStep(0.45, `[${idx + 1}/${total}] Decoding ${f.name} — this can take 10–60s for large files…`, '');

        // Yield 2 frames so the progress bar paints before decode blocks
        await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));

        const decodeStart = performance.now();
        let buffer;
        try {
          buffer = await decodeAudioFromArrayBuffer(arrayBuffer);
        } catch (err) {
          // Give a specific message for large WAVs
          throw Error(
            `decode failed (${err?.message || 'unknown'}). ` +
            `File is ${fmtBytes(f.size)}. On iPhone, try a smaller file (<30 MB) or convert to MP3/128kbps.`
          );
        }
        const decodeMs = Math.round(performance.now() - decodeStart);
        diag(`decoded in ${decodeMs}ms: ${buffer.duration.toFixed(1)}s, ${buffer.sampleRate}Hz, ${buffer.numberOfChannels}ch`);

        setStep(0.85, `[${idx + 1}/${total}] Decoded ${f.name} (${buffer.duration.toFixed(1)}s) — attaching…`, '');

        addAudioBuffer(f.name, buffer);
        okCount++;

        setStep(1, `[${idx + 1}/${total}] Loaded: ${f.name}`, 'done');
        setStatus('Loaded ' + f.name + ' (' + buffer.duration.toFixed(1) + 's)');
        diag(`audio loaded: ${f.name}`);
        continue;
      }

      const msg = `Unsupported file "${f.name}" (${f.type || ext || 'unknown'}). Audio: WAV/MP3/M4A/OGG/FLAC/AIFF. MIDI: .mid/.midi`;
      errors.push(msg);
      setStep(1, `[${idx + 1}/${total}] Skipped: ${f.name}`, 'error');
      diag('unsupported: ' + f.name + ' (' + (f.type || ext) + ')');
    } catch (err) {
      const reason = err?.message || String(err);
      const msg = `Failed: "${f.name}" — ${reason}`;
      errors.push(msg);
      diag('FAILED: ' + f.name + ' — ' + reason);
      console.error('[vizuaboy] error for', f.name, err);
      setStep(1, `[${idx + 1}/${total}] FAILED: ${f.name}`, 'error');
      await new Promise(r => setTimeout(r, 400));
    }
  }

  renderSources();

  if (errors.length) {
    showError(errors.join(' • '));
    setStatus(`${okCount}/${total} loaded · ${errors.length} failed`);
  } else {
    setStatus(`${okCount}/${total} file(s) loaded`);
  }

  setTimeout(() => {
    showUploadProgress(false);
  }, 1500);
}

/* ─────────────────────────────────────────────────────────────
   BACKGROUND MEDIA LOADING
   ───────────────────────────────────────────────────────────── */

async function loadBackground(fileList) {
  const f = (fileList || [])[0];
  hideError();

  if (!f) {
    setStatus('No background file selected');
    return;
  }

  const ext = extOf(f.name);
  const isImage = f.type.startsWith('image/') || IMAGE_EXTS.includes(ext);
  const isVideo = f.type.startsWith('video/') || VIDEO_EXTS.includes(ext);

  if (!isImage && !isVideo) {
    showError(`Background must be an image (PNG/JPG/WEBP) or short video (MP4/WEBM). Got: ${f.name}`);
    setStatus('Background failed');
    return;
  }

  try {
    diag('loading background: ' + f.name + ' (' + fmtBytes(f.size) + ')');
    showUploadProgress(true, `Loading background: ${f.name} (${fmtBytes(f.size)})`, 30, '');
    const media = await loadBackgroundFile(f);
    showUploadProgress(true, `Background ready: ${f.name}`, 100, 'done');

    const statusEl = $('bgMediaStatus');
    if (statusEl) statusEl.textContent = media.type.toUpperCase() + ' · ' + media.width + '×' + media.height;

    setStatus('Background loaded: ' + f.name);
    diag('background loaded: ' + f.name + ' → ' + media.width + '×' + media.height);
    setTimeout(() => showUploadProgress(false), 900);
  } catch (err) {
    const reason = err?.message || String(err);
    showError(`Background failed: "${f.name}" — ${reason}`);
    setStatus('Background failed');
    showUploadProgress(false);
  }
}

/* ─────────────────────────────────────────────────────────────
   SOURCE LIST + DRIVER SELECT
   ───────────────────────────────────────────────────────────── */

function renderSources() {
  const el = $('tracks');
  if (!el) return;

  const audio = state.sources.filter(s => s.kind === 'audio');
  const midi = state.sources.filter(s => s.kind === 'midi');

  if (!audio.length) {
    el.innerHTML = '<div class="small">No audio tracks loaded yet.</div>';
  } else {
    el.innerHTML = '';
    for (const s of audio) {
      const row = document.createElement('div');
      row.className = 'track';

      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = !s.muted;
      cb.title = 'Include in mix';
      cb.onchange = () => {
        setSourceMuted(s.id, !cb.checked);
        renderDriverSelect();
      };

      const name = document.createElement('span');
      name.className = 'src-name';
      name.textContent = s.name;
      name.title = s.name + ' · ' + s.buffer.duration.toFixed(1) + 's';

      const badge = document.createElement('span');
      badge.className = 'badge ok';
      badge.textContent = s.buffer.duration.toFixed(1) + 's';

      const vol = document.createElement('input');
      vol.type = 'range';
      vol.min = 0;
      vol.max = 1.5;
      vol.step = 0.01;
      vol.value = s.volume;
      vol.title = 'Track volume';
      vol.oninput = () => setSourceVolume(s.id, +vol.value);

      const rm = document.createElement('button');
      rm.textContent = '✕';
      rm.title = 'Remove';
      rm.onclick = () => {
        removeSource(s.id);
        renderSources();
        renderDriverSelect();
      };

      row.append(cb, name, badge, vol, rm);
      el.append(row);
    }
  }

  const countEl = $('sourceCount');
  if (countEl) {
    countEl.textContent = `${audio.length} AUDIO · ${midi.length ? 'MIDI LOADED' : 'NO MIDI'}`;
  }

  if (midi.length) {
    const midiInfo = $('midiInfo');
    if (midiInfo) {
      midiInfo.textContent = `${midi[0].name}: ${midi[0].midi.length} notes · ${midi[0].trackCount} track(s) · ${getBpm()} BPM`;
    }
    const bpmLabel = $('bpmLabel');
    if (bpmLabel) bpmLabel.textContent = getBpm() + ' BPM';
  } else {
    const bpmLabel = $('bpmLabel');
    if (bpmLabel) bpmLabel.textContent = 'AUDIO REACTIVE';
  }

  renderDriverSelect();
}

function renderDriverSelect() {
  const sel = $('driverSelect');
  if (!sel) return;

  const current = state.driverId;
  sel.innerHTML = '<option value="mix">Combined mix</option>';

  for (const s of state.sources) {
    if (s.kind !== 'audio') continue;
    const opt = document.createElement('option');
    opt.value = s.id;
    opt.textContent = s.name;
    sel.append(opt);
  }

  sel.value = [...sel.options].some(o => o.value === current) ? current : 'mix';
  state.driverId = sel.value;
}

/* ─────────────────────────────────────────────────────────────
   COLOR SYNC
   ───────────────────────────────────────────────────────────── */

function syncColorInputs() {
  const bg = $('bg');
  const accent = $('accent');
  const accent2 = $('accent2');
  const grid = $('grid');

  if (bg) bg.value = state.bg;
  if (accent) accent.value = state.primary;
  if (accent2) accent2.value = state.secondary;
  if (grid) grid.value = state.grid;

  document.documentElement.style.setProperty('--bg', state.bg);
  document.documentElement.style.setProperty('--accent', state.primary);
  document.documentElement.style.setProperty('--accent2', state.secondary);
  document.documentElement.style.setProperty('--grid', state.grid);
}

function syncPaletteSwatch(name) {
  document.querySelectorAll('.swatch').forEach(x => {
    x.classList.toggle('active', x.dataset.p === name);
  });
}

function applyPalette(name) {
  const p = PALETTES[name];
  if (!p) return;
  [state.bg, state.primary, state.secondary, state.grid] = p;
  state.paletteName = name;
  syncColorInputs();
  syncPaletteSwatch(name);
}

/* ─────────────────────────────────────────────────────────────
   UI BINDINGS
   ───────────────────────────────────────────────────────────── */

export function bindUI() {
  const playBtn = $('play');
  if (playBtn) {
    playBtn.onclick = () => {
      if (state.playing) {
        stop(false);
        playBtn.textContent = '▶ PLAY';
      } else {
        try {
          if (play()) {
            playBtn.textContent = 'Ⅱ PAUSE';
            setStatus('Playing · ' + state.sources.filter(s => s.kind === 'audio').length + ' source(s)');
          } else {
            showError('No audio loaded. Drop a WAV, MP3 or M4A first.');
            setStatus('Load audio first');
          }
        } catch (err) {
          showError('Playback failed: ' + (err.message || err));
        }
      }
    };
  }

  const stopBtn = $('stop');
  if (stopBtn) {
    stopBtn.onclick = () => {
      stop(true);
      if (playBtn) playBtn.textContent = '▶ PLAY';
    };
  }

  const errClose = $('errorBannerClose');
  if (errClose) errClose.onclick = hideError;

  // Audio file input
  const fileInput = $('files');
  if (fileInput) {
    fileInput.addEventListener('change', e => {
      const files = [...e.target.files];
      diag(`change fired on #files with ${files.length} file(s)`);
      showUploadProgress(true, `Selected ${files.length} file(s) — reading…`, 2, '');
      loadFiles(files);
      e.target.value = '';
    });
    fileInput.addEventListener('cancel', () => {
      diag('file picker cancelled');
      showUploadProgress(false);
      setStatus('No files selected');
    });
  }

  const drop = $('drop');
  if (drop) {
    drop.addEventListener('dragover', e => {
      e.preventDefault();
      drop.classList.add('drag');
    });
    drop.addEventListener('dragleave', () => drop.classList.remove('drag'));
    drop.addEventListener('drop', e => {
      e.preventDefault();
      drop.classList.remove('drag');
      diag(`audio drop: ${e.dataTransfer.files.length} file(s)`);
      loadFiles([...e.dataTransfer.files]);
    });
  }

  // Background media input
  const bgInput = $('bgFiles');
  if (bgInput) {
    bgInput.addEventListener('change', e => {
      const files = [...e.target.files];
      diag(`change fired on #bgFiles with ${files.length} file(s)`);
      showUploadProgress(true, `Selected background — reading…`, 2, '');
      loadBackground(files);
      e.target.value = '';
    });
    bgInput.addEventListener('cancel', () => {
      diag('background picker cancelled');
      showUploadProgress(false);
      setStatus('No background selected');
    });
  }

  const bgDrop = $('bgDrop');
  if (bgDrop) {
    bgDrop.addEventListener('dragover', e => {
      e.preventDefault();
      bgDrop.classList.add('drag');
    });
    bgDrop.addEventListener('dragleave', () => bgDrop.classList.remove('drag'));
    bgDrop.addEventListener('drop', e => {
      e.preventDefault();
      bgDrop.classList.remove('drag');
      diag(`bg drop: ${e.dataTransfer.files.length} file(s)`);
      loadBackground([...e.dataTransfer.files]);
    });
  }

  const clearBgBtn = $('clearBg');
  if (clearBgBtn) {
    clearBgBtn.onclick = () => {
      clearBackground();
      const statusEl = $('bgMediaStatus');
      if (statusEl) statusEl.textContent = 'NONE';
      setStatus('Background removed');
    };
  }

  const bgDistortMode = $('bgDistortMode');
  if (bgDistortMode) bgDistortMode.onchange = e => { state.bgDistortMode = e.target.value; };

  const bgOpacity = $('bgOpacity');
  if (bgOpacity) {
    bgOpacity.oninput = e => {
      state.bgOpacity = +e.target.value / 100;
      const out = $('bgOpacityVal');
      if (out) out.textContent = e.target.value + '%';
    };
  }

  const bgDistort = $('bgDistort');
  if (bgDistort) {
    bgDistort.oninput = e => {
      state.bgDistort = +e.target.value / 100;
      const out = $('bgDistortVal');
      if (out) out.textContent = e.target.value + '%';
    };
  }

  const driverSelect = $('driverSelect');
  if (driverSelect) driverSelect.onchange = e => { state.driverId = e.target.value; };

  document.querySelectorAll('[data-mode]').forEach(b => {
    b.onclick = () => {
      state.mode = b.dataset.mode;
      document.querySelectorAll('[data-mode]').forEach(x => x.classList.toggle('active', x === b));
      const sub = $('subOverlay');
      if (sub) {
        sub.textContent = `${state.sources.filter(s => s.kind === 'audio').length} SOURCE(S) · ${state.mode.toUpperCase()}`;
      }
    };
  });

  const sliders = {
    react: ['reactivity', 'reactVal', 100],
    speed: ['motion', 'speedVal', 100],
    detail: ['detail', 'detailVal', 100],
    depth: ['depth', 'depthVal', 100],
    mix: ['colorMix', 'mixVal', 100],
    glowAmt: ['glow', 'glowVal', 100],
  };

  for (const [id, [key, out, div]] of Object.entries(sliders)) {
    const input = $(id);
    if (!input) continue;
    input.oninput = () => {
      state[key] = +input.value / div;
      const outEl = $(out);
      if (outEl) outEl.textContent = input.value + '%';
    };
  }

  const glow = $('glow');
  if (glow) glow.onchange = e => { state.bloom = e.target.checked; };

  const labels = $('labels');
  if (labels) labels.onchange = e => { state.overlay = e.target.checked; };

  const presets = $('presets');
  if (presets) {
    presets.onclick = e => {
      const b = e.target.closest('[data-p]');
      if (b) applyPalette(b.dataset.p);
    };
  }

  const colorBindings = [
    ['bg', 'bg'],
    ['accent', 'primary'],
    ['accent2', 'secondary'],
    ['grid', 'grid'],
  ];
  for (const [id, key] of colorBindings) {
    const input = $(id);
    if (!input) continue;
    input.oninput = e => {
      state[key] = e.target.value;
      state.paletteName = null;
      syncPaletteSwatch(null);
      syncColorInputs();
    };
  }

  const randomBtn = $('random');
  if (randomBtn) {
    randomBtn.onclick = () => {
      Object.assign(state, randomPalette());
      state.paletteName = null;
      syncPaletteSwatch(null);
      syncColorInputs();
    };
  }

  const title = $('title');
  if (title) {
    title.oninput = e => {
      state.title = e.target.value || 'SEQUENCE / VISUAL';
      const overlay = $('titleOverlay');
      if (overlay) overlay.textContent = state.title;
    };
  }

  const aspect = $('aspect');
  if (aspect) {
    aspect.onchange = e => {
      state.aspect = e.target.value;
      resize();
    };
  }

  const quality = $('quality');
  if (quality) quality.onchange = e => { state.qualityMbps = +e.target.value; };

  const fps = $('fps');
  if (fps) fps.onchange = e => { state.fps = +e.target.value; };

  const includeAudio = $('includeAudio');
  if (includeAudio) includeAudio.onchange = e => { state.embedAudio = e.target.checked; };

  const separateAudio = $('separateAudio');
  if (separateAudio) separateAudio.onchange = e => { state.includeWav = e.target.checked; };

  const snapshotBtn = $('snapshot');
  if (snapshotBtn) snapshotBtn.onclick = snapshot;

  const fullscreenBtn = $('fullscreen');
  if (fullscreenBtn) {
    fullscreenBtn.onclick = () => {
      const p = document.querySelector('.preview');
      if (p && p.requestFullscreen) p.requestFullscreen();
    };
  }

  const exportBtn = $('export');
  if (exportBtn) exportBtn.onclick = exportBundle;

  syncColorInputs();
  renderSources();
}