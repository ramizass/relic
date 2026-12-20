// =====================================================================
// effects/halftone.js — render mode "Halftone print".
//
// Printing presses can only put ink or no ink, so they fake grey by
// changing the size of dots on a fixed, angled grid. Every printed photo
// in a newspaper or poster is built this way — sampling, like a signal.
//
// Each grid cell becomes one dot sized by the image's brightness (or
// darkness, for ink on paper). A weak signal makes the dots tremble and
// the colour plates slip out of register.
// =====================================================================

Effects.registerMode('halftone', {
  label: 'Halftone print',
  params: {
    cell:     { label: 'Dot spacing (px)', type: 'range', min: 3, max: 40, step: 1, default: 9, heavy: true },
    angle:    { label: 'Screen angle °', type: 'range', min: 0, max: 90, step: 1, default: 45, heavy: true },
    shape:    { label: 'Shape', type: 'select', options: { 'Dot': 'dot', 'Line': 'line', 'Square': 'square' }, default: 'dot' },
    colour:   { label: 'Colour', type: 'select', options: { 'Original colours': 'original', 'Palette': 'palette', 'Ink on paper': 'paper' }, default: 'original' },
    size:     { label: 'Dot size', type: 'range', min: 0.3, max: 1.6, step: 0.05, default: 1 },
    contrast: { label: 'Contrast', type: 'range', min: 0.5, max: 2.5, step: 0.05, default: 1.2 },
    wobble:   { label: 'Wobble', type: 'range', min: 0, max: 1, step: 0.05, default: 0.35 },
  },

  // Dots in the layer's own pixel space, cached until pixels or grid change
  dots(L, p) {
    const key = `${p.cell}|${p.angle}|${L.scale.toFixed(3)}|${L.pxVersion}`;
    const c = L.cache.halftone;
    if (c && c.key === key) return c;
    const iw = L.src.width, ih = L.src.height, px = L.srcPx;
    const step = p.cell / L.scale;                      // grid spacing in image pixels
    const a = p.angle * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a);
    const R = Math.hypot(iw, ih) / 2, cx = iw / 2, cy = ih / 2;
    const out = [];
    for (let v = -R; v <= R; v += step) {
      for (let u = -R; u <= R; u += step) {
        const x = cx + u * ca - v * sa, y = cy + u * sa + v * ca;
        if (x < 0 || y < 0 || x >= iw || y >= ih) continue;
        const i = ((y | 0) * iw + (x | 0)) * 4, al = px[i + 3] / 255;
        if (al < 0.05) continue;
        const lum = (0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2]) / 255;
        out.push(x, y, lum, al, px[i], px[i + 1], px[i + 2]);
      }
    }
    const res = { key, d: out, step };
    L.cache.halftone = res;
    return res;
  },

  draw(L, fx) {
    const p = L.params.halftone;
    const { ctx, t, snrNorm } = fx;
    const b = Layers.bounds(L);
    const { d, step } = this.dots(L, p);
    const weak = 1 - snrNorm;
    const tick = Math.floor(t * 24);
    const paper = p.colour === 'paper';
    const a = p.angle * Math.PI / 180;
    ctx.save();
    ctx.globalAlpha = L.opacity;
    ctx.translate(b.x, b.y);
    ctx.scale(L.scale, L.scale);
    if (paper) { ctx.fillStyle = '#efe9dc'; ctx.fillRect(0, 0, L.src.width, L.src.height); }
    // registration slip: the whole screen shifts a little when the signal is weak
    const slip = weak * weak * step * 0.6;
    ctx.translate((hash3(tick, 1, 7) - 0.5) * slip, (hash3(tick, 2, 7) - 0.5) * slip);
    const half = step / 2;
    let last = '';
    for (let n = 0; n < d.length; n += 7) {
      const x = d[n], y = d[n + 1], al = d[n + 3];
      let v = Math.min(1, Math.max(0, (d[n + 2] * L.brightness - 0.5) * p.contrast + 0.5));
      if (paper) v = 1 - v;                           // ink: darker image → bigger dot
      if (p.wobble > 0 && weak > 0) v *= 1 + (hash3(n, tick, 3) - 0.5) * p.wobble * weak * 1.2;
      const r = half * Math.sqrt(Math.max(0, v)) * 1.25 * p.size;   // area follows tone
      if (r < 0.15) continue;
      let col;
      if (paper) col = '#0a0a0a';
      else if (p.colour === 'palette') col = Palette.css[Math.round(Math.min(1, v) * 255)];
      else col = `rgb(${d[n + 4]},${d[n + 5]},${d[n + 6]})`;
      if (col !== last) { ctx.fillStyle = col; last = col; }
      ctx.globalAlpha = L.opacity * al;
      if (p.shape === 'square') ctx.fillRect(x - r, y - r, r * 2, r * 2);
      else if (p.shape === 'line') {
        ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.fillRect(-half, -r, step, r * 2); ctx.restore();
      } else { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); }
    }
    ctx.restore();
  },
});
