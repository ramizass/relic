// =====================================================================
// effects/vhs.js — modifier "VHS".
//
// Video tape: colour is stored at lower resolution than brightness, so red
// and blue smear sideways; the tape wobbles, so lines shift left and right;
// a worn tape shows a rolling "tracking" band of noise. A weak signal makes
// all of it stronger.
// =====================================================================

Effects.registerModifier('vhs', {
  label: 'VHS',
  short: 'VHS',
  params: {
    chroma:    { label: 'Colour bleed', type: 'range', min: 0, max: 1, step: 0.05, default: 0.5 },
    wobble:    { label: 'Line wobble', type: 'range', min: 0, max: 1, step: 0.05, default: 0.35 },
    tracking:  { label: 'Tracking band', type: 'range', min: 0, max: 1, step: 0.05, default: 0.5 },
    scanlines: { label: 'Scan lines', type: 'range', min: 0, max: 1, step: 0.05, default: 0.3 },
    noise:     { label: 'Noise', type: 'range', min: 0, max: 1, step: 0.05, default: 0.25 },
  },

  // Edits the layer's own pixels before it is placed
  process(fx, buf, p, L) {
    const { k, t, snrNorm } = fx;
    const weak = 1 - snrNorm, amt = 0.35 + 0.65 * weak;
    const bl = Layers.bounds(L);
    const x0 = Math.max(0, Math.floor(bl.x * k)), y0 = Math.max(0, Math.floor(bl.y * k));
    const x1 = Math.min(buf.width, Math.ceil((bl.x + bl.w) * k)), y1 = Math.min(buf.height, Math.ceil((bl.y + bl.h) * k));
    const w = x1 - x0, h = y1 - y0;
    if (w < 2 || h < 2) return;
    const ctx = buf.drawingContext;
    const src = ctx.getImageData(x0, y0, w, h), s = src.data;
    const out = ctx.createImageData(w, h), o = out.data;
    const step = Math.floor(t * 48);
    const cs = Math.round(p.chroma * 6 * k * amt);                   // red / blue offset
    const bandY = ((t * 1.0) % 1) * h * 1.3 - h * 0.15, bandH = h * 0.07;  // rolls down once per loop
    const lineH = Math.max(1, Math.round(2 * k));
    let seed = (step * 2654435761) >>> 0;
    const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    for (let y = 0; y < h; y++) {
      const inBand = p.tracking > 0 && Math.abs(y - bandY) < bandH;
      let shift = (hash3(y >> 2, step, 11) - 0.5) * 2 * p.wobble * 3 * k * amt;
      if (inBand) shift += (hash3(y, step, 13) - 0.5) * 30 * k * p.tracking;
      shift = Math.round(shift);
      const dark = p.scanlines > 0 && (Math.floor(y / lineH) % 2) ? 1 - p.scanlines * 0.45 : 1;
      const nAmt = (p.noise * 50 * amt + (inBand ? 120 * p.tracking : 0));
      const row = y * w;
      for (let x = 0; x < w; x++) {
        const xr = Math.min(w - 1, Math.max(0, x - shift + cs));
        const xg = Math.min(w - 1, Math.max(0, x - shift));
        const xb = Math.min(w - 1, Math.max(0, x - shift - cs));
        const i = (row + x) * 4, ig = (row + xg) * 4;
        const n = nAmt ? (rand() - 0.5) * nAmt : 0;
        o[i] = (s[(row + xr) * 4] + n) * dark;
        o[i + 1] = (s[ig + 1] + n) * dark;
        o[i + 2] = (s[(row + xb) * 4 + 2] + n) * dark;
        o[i + 3] = Math.max(s[(row + xr) * 4 + 3], s[ig + 3], s[(row + xb) * 4 + 3]);
      }
    }
    ctx.putImageData(out, x0, y0);
  },
});
