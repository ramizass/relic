// =====================================================================
// effects/duotone.js — render mode "Duotone".
//
// Two inks instead of four: every tone of the image becomes a mix between
// a shadow colour and a highlight colour (the classic two-colour poster).
// The layer's own brightness and Invert still apply.
// =====================================================================

Effects.registerMode('duotone', {
  label: 'Duotone',
  params: {
    shadow:    { label: 'Shadow colour', type: 'color', default: '#1f1b4d' },
    highlight: { label: 'Highlight colour', type: 'color', default: '#ff6b5c' },
    contrast:  { label: 'Contrast', type: 'range', min: 0.5, max: 2.5, step: 0.05, default: 1.15, heavy: true },
    balance:   { label: 'Balance', type: 'range', min: -0.5, max: 0.5, step: 0.01, default: 0, heavy: true },
  },

  // The duotone image, rebuilt only when pixels or colours change
  image(L, p) {
    const key = `${p.shadow}|${p.highlight}|${p.contrast}|${p.balance}|${L.brightness}|${L.pxVersion}`;
    const c = L.cache.duotone;
    if (c && c.key === key) return c.canvas;
    const w = L.src.width, h = L.src.height, src = L.srcPx;
    const canvas = (c && c.canvas.width === w && c.canvas.height === h) ? c.canvas : document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const g = canvas.getContext('2d');
    const img = g.createImageData(w, h), o = img.data;
    const [r0, g0, b0] = Palette.hexToRgb(p.shadow), [r1, g1, b1] = Palette.hexToRgb(p.highlight);
    const lut = new Uint8ClampedArray(256 * 3);       // tone → colour
    for (let i = 0; i < 256; i++) {
      let v = (i / 255 - 0.5 + p.balance) * p.contrast + 0.5;
      v = Math.min(1, Math.max(0, v));
      lut[i * 3] = r0 + (r1 - r0) * v; lut[i * 3 + 1] = g0 + (g1 - g0) * v; lut[i * 3 + 2] = b0 + (b1 - b0) * v;
    }
    for (let i = 0; i < src.length; i += 4) {
      const lum = Math.min(255, (0.299 * src[i] + 0.587 * src[i + 1] + 0.114 * src[i + 2]) * L.brightness) | 0;
      o[i] = lut[lum * 3]; o[i + 1] = lut[lum * 3 + 1]; o[i + 2] = lut[lum * 3 + 2]; o[i + 3] = src[i + 3];
    }
    g.putImageData(img, 0, 0);
    L.cache.duotone = { key, canvas };
    return canvas;
  },

  draw(L, fx) {
    const p = L.params.duotone;
    const b = Layers.bounds(L);
    fx.ctx.globalAlpha = L.opacity;
    fx.ctx.drawImage(this.image(L, p), b.x, b.y, b.w, b.h);
    fx.ctx.globalAlpha = 1;
  },
});
