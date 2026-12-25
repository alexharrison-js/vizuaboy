import vectorPanel from './vector.js';
import spectrumPanel from './spectrum.js';
import rollPanel from './roll.js';
import auxPanel from './aux.js';
import lanesPanel from './lanes.js';
import keysPanel from './keys.js';

const LAYOUT = [
  { id: '01 VECTOR',   x: 0.00, y: 0.00, w: 0.25, h: 0.16, render: vectorPanel },
  { id: '02 SPECTRUM', x: 0.25, y: 0.00, w: 0.75, h: 0.16, render: spectrumPanel },
  { id: '03 ROLL',     x: 0.00, y: 0.16, w: 1.00, h: 0.38, render: rollPanel },
  { id: '04 AUX',      x: 0.00, y: 0.54, w: 0.56, h: 0.20, render: auxPanel },
  { id: '05 LANES',    x: 0.56, y: 0.54, w: 0.44, h: 0.20, render: lanesPanel },
  { id: '06 KEYS',     x: 0.00, y: 0.74, w: 1.00, h: 0.26, render: keysPanel },
];

export default function dashboard(ctx) {
  const { g, w, h } = ctx;

  if (!ctx.bgDrawn) {
    g.fillStyle = '#e8e6e1';
    g.fillRect(0, 0, w, h);
  } else {
    g.fillStyle = 'rgba(232,230,225,0.86)';
    g.fillRect(0, 0, w, h);
  }

  for (const panel of LAYOUT) {
    const x = panel.x * w;
    const y = panel.y * h;
    const pw = panel.w * w;
    const ph = panel.h * h;

    g.save();
    g.beginPath();
    g.rect(x, y, pw, ph);
    g.clip();
    g.translate(x, y);

    g.strokeStyle = '#c5c2bb';
    g.lineWidth = 1;
    g.strokeRect(0.5, 0.5, pw - 1, ph - 1);

    g.fillStyle = '#1a1a1a';
    g.font = 'bold 13px ui-monospace,monospace';
    g.fillText(panel.id, 14, 20);

    panel.render({ ...ctx, g, w: pw, h: ph, pad: 34 });
    g.restore();
  }
}