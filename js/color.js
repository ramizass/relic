// =====================================================================
// color.js — palette ramp and layer tinting.
//
// The ramp maps brightness (0–255) to a color:
//   0%   shadow  →  50% mid  →  85% high  →  100% peak
// A brighter "peak" gives the highlights more luminance, which keeps
// fine detail sharp after video compression (pure red loses detail).
// =====================================================================

const Palette = {
  lut: [],          // 256 × [r, g, b]
  version: 0,       // increases on every change (effects use it to refresh caches)
  css: [],          // same colors as 'rgb(...)' strings (for particles)

  hexToRgb(hex) {
    const n = parseInt(hex.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  },

  rebuild() {
    const p = State.palette;
    const stops = [
      [0, this.hexToRgb(p.shadow)],
      [0.5, this.hexToRgb(p.mid)],
      [0.85, this.hexToRgb(p.high)],
      [1, this.hexToRgb(p.peak)],
    ];
    this.lut = [];
    this.css = [];
    for (let i = 0; i < 256; i++) {
      const t = i / 255;
      let k = 0;
      while (k < stops.length - 2 && t > stops[k + 1][0]) k++;
      const [t0, c0] = stops[k], [t1, c1] = stops[k + 1];
      const f = (t - t0) / (t1 - t0);
      const c = [0, 1, 2].map((j) => Math.round(c0[j] + (c1[j] - c0[j]) * f));
      this.lut.push(c);
      this.css.push(`rgb(${c[0]},${c[1]},${c[2]})`);
    }
    this.version++;
  },

  // Returns a new p5.Image: the layer's pixels mapped to the palette
  // (or kept in original colors when usePalette is off), times brightness.
  // keyBlack: dark pixels become transparent (brightness → opacity), so
  // artwork drawn on black can sit on any background color.
  // reuse: an image of the same size to draw into (video layers re-tint every frame)
  tint(p, w, h, usePalette, gain, keyBlack, reuse) {
    const out = reuse && reuse.width === w && reuse.height === h ? reuse : createImage(w, h);
    out.loadPixels();
    const o = out.pixels, lut = this.lut;
    for (let i = 0; i < p.length; i += 4) {
      const lum = Math.min(1, (0.299 * p[i] + 0.587 * p[i + 1] + 0.114 * p[i + 2]) / 255 * gain);
      let alpha = p[i + 3];
      if (keyBlack) alpha = Math.round(alpha * Math.min(1, lum * 1.15));
      if (usePalette) {
        // keyed: tone comes from opacity, so use the upper part of the ramp for color
        const c = lut[keyBlack ? Math.round(150 + 105 * lum) : Math.round(lum * 255)];
        o[i] = c[0]; o[i + 1] = c[1]; o[i + 2] = c[2];
      } else if (keyBlack) {
        const k = lum > 0.001 ? 1 / Math.min(1, lum * 1.15) : 1;    // undo the darkening
        o[i] = Math.min(255, p[i] * gain * k);
        o[i + 1] = Math.min(255, p[i + 1] * gain * k);
        o[i + 2] = Math.min(255, p[i + 2] * gain * k);
      } else {
        o[i] = Math.min(255, p[i] * gain);
        o[i + 1] = Math.min(255, p[i + 1] * gain);
        o[i + 2] = Math.min(255, p[i + 2] * gain);
      }
      o[i + 3] = alpha;
    }
    out.updatePixels();
    return out;
  },
};
