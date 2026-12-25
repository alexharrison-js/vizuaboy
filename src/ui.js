import { state } from './state.js';
import { PALETTES, randomPalette } from './palette.js';
import {
  decodeAudioFile, addAudioBuffer, removeSource,
  setSourceVolume, setSourceMuted, play, stop,
} from './audio-engine.js';
import { parseMidi, getBpm, hasMidi } from './midi.js';
import { resize, initVisual } from './visual-engine.js';
import { exportBundle, snapshot } from './export.js';
import { loadBackgroundFile, clearBackground } from './background-media.js';

const $ = id => document.getElementById(id);

export function setStatus(s) { $('status').textContent = s; }

function syncColorInputs() {
  $('bg').value = state.bg;
  $('accent').value = state.primary;
  $('accent2').value = state.secondary;
  $('grid').value = state.grid;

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

function renderSources() {
  const el = $('tracks');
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
      cb.onchange = () => { setSourceMuted(s.id, !cb.checked); renderDriverSelect(); };

      const name = document.createElement('span');
      name.textContent = s.name;
      name.title = s.name;

      const vol = document.createElement('input');
      vol.type = 'range';
      vol.min = 0; vol.max = 1.5; vol.step = 0.01;
      vol.value = s.volume;
      vol.title = 'Track volume';
      vol.oninput = () => setSourceVolume(s.id, +vol.value);

      const rm = document.createElement('button');
      rm.textContent = '✕';
      rm.title = 'Remove';
      rm.onclick = () => { removeSource(s.id); renderSources(); renderDriverSelect(); };

      row.append(cb, name, vol, rm);
      el.append(row);
    }
  }

  $('sourceCount').textContent = `${audio.length} AUDIO · ${midi.length ? 'MIDI LOADED' : 'NO MIDI'}`;

  if (midi.length) {
    $('midiInfo').textContent = `${midi[0].name}: ${midi[0].midi.length} notes · ${midi[0].trackCount} track(s) · ${getBpm()} BPM`;
    $('bpmLabel').textContent = getBpm() + ' BPM';
  } else {
    $('bpmLabel').textContent = 'AUDIO REACTIVE';
  }

  renderDriverSelect();
}

function renderDriverSelect() {
  const sel = $('driverSelect');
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

async function loadFiles(files) {
  for (const f of files) {
    const ext = f.name.toLowerCase().split('.').pop();
    if (ext === 'mid' || ext === 'midi') {
      try {
        parseMidi(await f.arrayBuffer(), f.name);
        setStatus('MIDI loaded: ' + f.name);
      } catch (err) {
        setStatus('MIDI import failed: ' + err.message);
      }
      continue;
    }

    if (!f.type.startsWith('audio/') && !['wav', 'aif', 'aiff', 'mp3', 'm4a', 'ogg'].includes(ext)) continue;

    try {
      const buffer = await decodeAudioFile(f);
      addAudioBuffer(f.name, buffer);
      setStatus('Loaded ' + f.name);
    } catch {
      setStatus('Could not decode ' + f.name + ' — try WAV or AIFF');
    }
  }
  renderSources();
}

async function loadBackground(files) {
  const f = files[0];
  if (!f) return;
  try {
    const media = await loadBackgroundFile(f);
    $('bgMediaStatus').textContent = media.type.toUpperCase();
    setStatus('Background loaded: ' + f.name);
  } catch (err) {
    setStatus('Background error: ' + err.message);
  }
}

export function bindUI() {
  // Transport
  $('play').onclick = () => {
    if (state.playing) {
      stop(false);
      $('play').textContent = '▶ PLAY';
    } else if (play()) {
      $('play').textContent = 'Ⅱ PAUSE';
      setStatus('Playing · ' + state.sources.filter(s => s.kind === 'audio').length + ' source(s)');
    } else {
      setStatus('Load audio first');
    }
  };

  $('stop').onclick = () => {
    stop(true);
    $('play').textContent = '▶ PLAY';
  };

  // Audio files
  $('files').onchange = e => loadFiles([...e.target.files]);

  const drop = $('drop');
  drop.ondragover = e => { e.preventDefault(); drop.classList.add('drag'); };
  drop.ondragleave = () => drop.classList.remove('drag');
  drop.ondrop = e => {
    e.preventDefault();
    drop.classList.remove('drag');
    loadFiles([...e.dataTransfer.files]);
  };

  // Background media
  $('bgFiles').onchange = e => loadBackground([...e.target.files]);

  const bgDrop = $('bgDrop');
  bgDrop.ondragover = e => { e.preventDefault(); bgDrop.classList.add('drag'); };
  bgDrop.ondragleave = () => bgDrop.classList.remove('drag');
  bgDrop.ondrop = e => {
    e.preventDefault();
    bgDrop.classList.remove('drag');
    loadBackground([...e.dataTransfer.files]);
  };

  $('clearBg').onclick = () => {
    clearBackground();
    $('bgMediaStatus').textContent = 'NONE';
    setStatus('Background removed');
  };

  $('bgDistortMode').onchange = e => { state.bgDistortMode = e.target.value; };

  $('bgOpacity').oninput = e => {
    state.bgOpacity = +e.target.value / 100;
    $('bgOpacityVal').textContent = e.target.value + '%';
  };

  $('bgDistort').oninput = e => {
    state.bgDistort = +e.target.value / 100;
    $('bgDistortVal').textContent = e.target.value + '%';
  };

  // Driver
  $('driverSelect').onchange = e => { state.driverId = e.target.value; };

  // Visual modes
  document.querySelectorAll('[data-mode]').forEach(b => {
    b.onclick = () => {
      state.mode = b.dataset.mode;
      document.querySelectorAll('[data-mode]').forEach(x => x.classList.toggle('active', x === b));
      $('subOverlay').textContent = `${state.sources.filter(s => s.kind === 'audio').length} SOURCE(S) · ${state.mode.toUpperCase()}`;
    };
  });

  // Sliders
  const sliders = {
    react: ['reactivity', 'reactVal', 100],
    speed: ['motion', 'speedVal', 100],
    detail: ['detail', 'detailVal', 100],
    depth: ['depth', 'depthVal', 100],
    mix: ['colorMix', 'mixVal', 100],
    glowAmt: ['glow', 'glowVal', 100],
  };

  for (const [id, [key, out, div]] of Object.entries(sliders)) {
    $(id).oninput = () => {
      state[key] = +$(id).value / div;
      $(out).textContent = $(id).value + '%';
    };
  }

  // Checkboxes
  $('glow').onchange = e => { state.bloom = e.target.checked; };
  $('labels').onchange = e => { state.overlay = e.target.checked; };

  // Palette swatches
  $('presets').onclick = e => {
    const b = e.target.closest('[data-p]');
    if (b) applyPalette(b.dataset.p);
  };

  // Color inputs
  for (const [id, key] of [['bg', 'bg'], ['accent', 'primary'], ['accent2', 'secondary'], ['grid', 'grid']]) {
    $(id).oninput = e => {
      state[key] = e.target.value;
      state.paletteName = null;
      syncPaletteSwatch(null);
      syncColorInputs();
    };
  }

  $('random').onclick = () => {
    Object.assign(state, randomPalette());
    state.paletteName = null;
    syncPaletteSwatch(null);
    syncColorInputs();
  };

  // Title
  $('title').oninput = e => {
    state.title = e.target.value || 'SEQUENCE / VISUAL';
    $('titleOverlay').textContent = state.title;
  };

  // Export settings
  $('aspect').onchange = e => {
    state.aspect = e.target.value;
    resize();
  };

  $('quality').onchange = e => { state.qualityMbps = +e.target.value; };
  $('fps').onchange = e => { state.fps = +e.target.value; };
  $('includeAudio').onchange = e => { state.embedAudio = e.target.checked; };
  $('separateAudio').onchange = e => { state.includeWav = e.target.checked; };

  // Actions
  $('snapshot').onclick = snapshot;
  $('fullscreen').onclick = () => {
    const p = document.querySelector('.preview');
    if (p.requestFullscreen) p.requestFullscreen();
  };

  $('export').onclick = exportBundle;

  // initial UI sync
  syncColorInputs();
  renderSources();
}