export default function vectorPanel({ g, w, h, stereo, pad }) {
  g.fillStyle = '#111';
  g.font = '11px ui-monospace,monospace';
  const cx = w * 0.5, cy = h * 0.5 + 8;
  const r = Math.min(w, h) * 0.26;

  g.strokeStyle = '#bdbab3';
  g.lineWidth = 1;
  g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.stroke();

  g.fillStyle = '#777';
  g.font = '10px ui-monospace,monospace';
  g.fillText('L', cx - r - 12, cy - r * 0.6);
  g.fillText('R', cx + r + 4, cy - r * 0.6);

  if (stereo) {
    g.strokeStyle = '#1a1a1a';
    g.lineWidth = 1.2;
    g.beginPath();
    const len = Math.min(stereo.l.length, 512);
    for (let i = 0; i < len; i++) {
      const x = cx + stereo.l[i] * r;
      const y = cy - stereo.r[i] * r;
      i === 0 ? g.moveTo(x, y) : g.lineTo(x, y);
    }
    g.stroke();

    const corr = stereo.corr.toFixed(2);
    const widthPct = Math.round(stereo.width * 100) + '%';
    const bal = (stereo.bal >= 0 ? 'R ' : 'L ') + Math.abs(stereo.bal).toFixed(1);

    g.fillStyle = '#555';
    g.font = '9px ui-monospace,monospace';
    g.fillText('CORR', 14, h - 18);
    g.fillText('WIDTH', w * 0.42, h - 18);
    g.fillText('BAL', w * 0.75, h - 18);

    g.fillStyle = '#111';
    g.font = '11px ui-monospace,monospace';
    g.fillText((stereo.corr >= 0 ? '+' : '') + corr, 14, h - 4);
    g.fillText(widthPct, w * 0.42, h - 4);
    g.fillText(bal, w * 0.75, h - 4);
  }
}