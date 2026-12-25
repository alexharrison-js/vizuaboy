import { mix } from '../palette.js';

export default function y2kMatrix({ g, w, h, t, analysis, analysisState, state }) {
  const { primary, secondary, bg, grid, detail, reactivity } = state;
  const react = reactivity / 0.75;
  const rms = analysis ? analysis.rms : 0;

  // Dark CRT wash
  g.fillStyle = 'rgba(7,3,14,0.82)';
  g.fillRect(0, 0, w, h);

  const pad = 28;
  const gap = 14;
  const colW = (w - pad * 2 - gap) / 2;
  const rowH = (h - pad * 2 - gap * 2) / 3;

  const panels = [
    { x: pad, y: pad, w: colW, h: rowH, title: 'SPECTRUM WATERFALL' },
    { x: pad + colW + gap, y: pad, w: colW, h: rowH, title: 'OSCILLOSCOPE / VU' },
    { x: pad, y: pad + rowH + gap, w: colW * 0.55, h: rowH, title: 'VECTOR / RADAR' },
    { x: pad + colW * 0.55 + gap, y: pad + rowH + gap, w: colW * 0.45 - gap, h: rowH, title: 'BANDS' },
    { x: pad, y: pad + (rowH + gap) * 2, w: colW, h: rowH, title: 'CLOCK / METERS' },
    { x: pad + colW + gap, y: pad + (rowH + gap) * 2, w: colW, h: rowH, title: 'SCOPE / GLITCH' },
  ];

  for (const p of panels) {
    g.strokeStyle = mix(primary, grid, 0.35);
    g.lineWidth = 1;
    g.strokeRect(p.x, p.y, p.w, p.h);
    g.fillStyle = 'rgba(0,0,0,0.35)';
    g.fillRect(p.x, p.y, p.w, 22);
    g.fillStyle = primary;
    g.font = 'bold 11px ui-monospace,monospace';
    g.fillText(p.title, p.x + 8, p.y + 15);
  }

  // 1. Spectrum waterfall
  {
    const p = panels[0];
    const rows = 34;
    const cols = Math.round(64 + detail * 64);
    for (let r = 0; r < rows; r++) {
      const hist = analysisState?.history[(analysisState.historyIndex - r + 64) % 64];
      g.beginPath();
      for (let c = 0; c < cols; c++) {
        const v = hist ? hist[Math.floor(c / cols * 255)] : 0;
        const x = p.x + 8 + (c / cols) * (p.w - 16);
        const y = p.y + p.h - 10 - r * ((p.h - 34) / rows) - v * 26 * react;
        c === 0 ? g.moveTo(x, y) : g.lineTo(x, y);
      }
      g.strokeStyle = mix(primary, secondary, r / rows);
      g.globalAlpha = 0.25 + (1 - r / rows) * 0.65;
      g.lineWidth = 1.2;
      g.stroke();
    }
    g.globalAlpha = 1;
  }

  // 2. Oscilloscope + VU
  {
    const p = panels[1];
    const mid = p.y + p.h * 0.45;
    if (analysis) {
      const time = analysis.time;
      g.beginPath();
      for (let i = 0; i < time.length; i += 2) {
        const x = p.x + 10 + (i / time.length) * (p.w - 20);
        const y = mid + ((time[i] - 128) / 128) * (p.h * 0.3) * react;
        i === 0 ? g.moveTo(x, y) : g.lineTo(x, y);
      }
      g.strokeStyle = secondary;
      g.lineWidth = 2;
      if (state.bloom) { g.shadowColor = secondary; g.shadowBlur = state.glow * 22; }
      g.stroke();
      g.shadowBlur = 0;
    }
    // VU bars
    const bars = 16;
    const bw = (p.w - 24) / bars;
    for (let i = 0; i < bars; i++) {
      const v = analysis ? analysis.bins[Math.floor(i / bars * 255)] : 0;
      const bh = Math.max(2, v * (p.h * 0.35) * react);
      g.fillStyle = i > bars * 0.75 ? '#ff3355' : primary;
      g.globalAlpha = 0.4 + v * 0.6;
      g.fillRect(p.x + 12 + i * bw, p.y + p.h - 8 - bh, Math.max(1, bw - 3), bh);
    }
    g.globalAlpha = 1;
  }

  // 3. Vector / radar
  {
    const p = panels[2];
    const cx = p.x + p.w / 2, cy = p.y + p.h / 2 + 8;
    const r = Math.min(p.w, p.h) * 0.34;
    g.strokeStyle = mix(primary, grid, 0.5);
    g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.arc(cx, cy, r * 0.55, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.moveTo(cx - r, cy); g.lineTo(cx + r, cy); g.stroke();
    g.beginPath(); g.moveTo(cx, cy - r); g.lineTo(cx, cy + r); g.stroke();

    const ang = t * 2.2;
    const sweep = g.createLinearGradient(cx, cy, cx + Math.cos(ang) * r, cy + Math.sin(ang) * r);
    sweep.addColorStop(0, primary);
    sweep.addColorStop(1, 'rgba(0,255,200,0)');
    g.strokeStyle = sweep;
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(cx, cy);
    g.lineTo(cx + Math.cos(ang) * r, cy + Math.sin(ang) * r);
    g.stroke();

    // dots
    for (let i = 0; i < 40; i++) {
      const a = i * 0.618 * Math.PI * 2;
      const rr = r * (0.2 + (i / 40) * 0.75);
      const v = analysis ? analysis.bins[(i * 6) % 256] : 0;
      g.beginPath();
      g.arc(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, 1.5 + v * 4 * react, 0, Math.PI * 2);
      g.fillStyle = i % 2 ? secondary : primary;
      g.globalAlpha = 0.4 + v;
      g.fill();
    }
    g.globalAlpha = 1;
  }

  // 4. Band meters
  {
    const p = panels[3];
    const labels = ['LOW', 'MID', 'HIGH', 'RMS'];
    const vals = analysis ? [analysis.low, analysis.mid, analysis.high, analysis.rms] : [0, 0, 0, 0];
    labels.forEach((label, i) => {
      const y = p.y + 44 + i * ((p.h - 54) / 4);
      const val = Math.min(1, vals[i] * 1.8 * react);
      g.fillStyle = '#1b1026';
      g.fillRect(p.x + 12, y, p.w - 74, 16);
      g.fillStyle = i % 2 ? secondary : primary;
      g.fillRect(p.x + 12, y, (p.w - 74) * val, 16);
      g.fillStyle = '#fff';
      g.font = '10px ui-monospace,monospace';
      g.fillText(label, p.x + p.w - 54, y + 12);
      g.fillText(Math.round(val * 100) + '%', p.x + p.w - 30, y + 12);
    });
  }

  // 5. Clock / meters
  {
    const p = panels[4];
    g.fillStyle = '#f0eee9';
    g.font = 'bold 46px ui-monospace,monospace';
    const secs = Math.floor(t);
    const mm = String(Math.floor(secs / 60)).padStart(2, '0');
    const ss = String(secs % 60).padStart(2, '0');
    g.fillText(`${mm}:${ss}`, p.x + 16, p.y + p.h * 0.55);

    g.fillStyle = primary;
    g.font = '12px ui-monospace,monospace';
    g.fillText('Y2K AUDIO ANALYZER · MODE ' + state.mode.toUpperCase(), p.x + 16, p.y + 40);

    // pulsing dot
    const pulse = 6 + rms * 18;
    g.beginPath();
    g.arc(p.x + p.w - 34, p.y + 44, pulse, 0, Math.PI * 2);
    g.fillStyle = primary;
    g.globalAlpha = 0.4 + rms;
    g.fill();
    g.globalAlpha = 1;
  }

  // 6. Scope glitch
  {
    const p = panels[5];
    if (analysis) {
      const time = analysis.time;
      for (let layer = 0; layer < 3; layer++) {
        g.beginPath();
        for (let i = 0; i < time.length; i += 4) {
          const x = p.x + 8 + (i / time.length) * (p.w - 16);
          const y = p.y + p.h * 0.5 + ((time[i] - 128) / 128) * (p.h * 0.32) * react +
            Math.sin(i * 0.06 + t * 4 + layer) * 5;
          i === 0 ? g.moveTo(x, y) : g.lineTo(x, y);
        }
        g.strokeStyle = layer === 0 ? primary : (layer === 1 ? secondary : '#ff44aa');
        g.globalAlpha = 0.55;
        g.lineWidth = 1.6;
        g.stroke();
      }
      g.globalAlpha = 1;
    }
  }

  // CRT scanline overlay
  g.fillStyle = 'rgba(0,0,0,0.16)';
  for (let y = 0; y < h; y += 3) g.fillRect(0, y, w, 1);
}