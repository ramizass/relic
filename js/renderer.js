// =====================================================================
// renderer.js — draws one frame of the whole project into a target.
//
// Order (back → front):
//   background (palette shadow, custom color or transparent) → overlays "behind" → layers bottom→top
//   → overlays "in front"
//
// The same function draws the live preview (k = 1) and exports (k = 2 for 2×),
// so what you see is exactly what gets exported.
// =====================================================================

const Renderer = {
  lightBg: false,     // true when the background is light (effects then avoid additive glow)

  // opts.opaque → never transparent (MP4 has no transparency)
  render(g, frame, opts = {}) {
    const W = State.canvas.w, H = State.canvas.h;
    const k = g.width / W;                       // output pixels per canvas pixel
    const N = loopFrames();
    const t = (frame % N) / N;                   // position in the loop, 0–1
    const snr = Signal.snrAt(t);
    const fx = { g, ctx: g.drawingContext, k, t, snr, snrNorm: Math.min(1, Math.max(0, snr / 30)),
                 frame, W, H };

    g.push();
    g.scale(k);
    const bg = State.background;
    const mode = bg.mode === 'transparent' && opts.opaque ? 'palette' : bg.mode;
    const color = mode === 'custom' ? bg.color : State.palette.shadow;
    if (mode === 'transparent') {
      g.clear();
      this.lightBg = false;
    } else {
      g.background(color);
      const [r, gg, b] = Palette.hexToRgb(color);
      this.lightBg = (0.299 * r + 0.587 * gg + 0.114 * b) / 255 > 0.5;
    }
    this.overlays(fx, 'back');
    for (const L of State.layers) {
      if (L.visible) this.layer(L, fx);
    }
    this.overlays(fx, 'front');
    g.pop();
    return snr;
  },

  // Draw one layer. Without modifiers or a blend mode it is drawn straight onto the target.
  // With modifiers it is first drawn into its own buffer, so modifiers can
  // copy it (ghost echoes) or edit its pixels before it is placed.
  layer(L, fx) {
    if (!Effects.modes[L.mode]) L.mode = 'plain';
    if (!L.params[L.mode]) Layers.ensureParams(L);        // settings missing → fill defaults
    const mode = Effects.modes[L.mode];
    const mods = [];
    for (const [key, def] of Object.entries(Effects.modifiers)) {
      const p = L.modifiers[key];
      if (p && p.enabled) mods.push({ def, p });
    }
    const blend = L.blend || 'source-over';
    if (!mods.length && blend === 'source-over') { mode.draw(L, fx); this.over(mode, L, fx, mods); return; }

    const buf = this.layerBuffer(fx.g);
    buf.clear();
    const lfx = Object.assign({}, fx, { g: buf, ctx: buf.drawingContext });
    buf.push();
    buf.scale(fx.k);
    for (const m of mods) if (m.def.transform) m.def.transform(lfx, m.p, L, buf.drawingContext);   // e.g. Slow zoom
    mode.draw(L, lfx);
    buf.pop();

    for (const m of mods) if (m.def.process) m.def.process(lfx, buf, m.p, L);  // edit the layer's pixels
    for (const m of mods) if (m.def.behind) m.def.behind(fx, buf, m.p, L);     // draw copies behind it

    const ctx = fx.ctx;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = blend !== 'source-over' ? blend
      : (mode.blend === 'lighter' ? glowBlend() : 'source-over');
    ctx.drawImage(buf.elt, 0, 0);
    ctx.restore();
    this.over(mode, L, fx, mods);
  },

  // Marks a mode draws on top, after modifiers and blend (e.g. Target track boxes),
  // so a line screen or packet loss doesn't cut through them
  over(mode, L, fx, mods) {
    if (!mode.drawOver) return;
    fx.ctx.save();
    fx.ctx.globalCompositeOperation = 'source-over';
    for (const m of mods) if (m.def.transform) m.def.transform(fx, m.p, L, fx.ctx);   // marks follow the same move
    mode.drawOver(L, fx);
    fx.ctx.restore();
  },

  // One reusable transparent buffer per output size
  buffers: new Map(),
  layerBuffer(g) {
    const key = `${g.width}x${g.height}`;
    let b = this.buffers.get(key);
    if (!b) {
      b = createGraphics(g.width, g.height);
      b.pixelDensity(1);
      this.buffers.set(key, b);
    }
    return b;
  },

  overlays(fx, placement) {
    for (const [key, def] of Object.entries(Effects.overlays)) {
      const p = State.overlays[key];
      if (p && p.enabled && p.placement === placement) def.draw(fx, p);
    }
  },
};

// Blend mode for glow effects: add light on dark backgrounds,
// plain painting on light backgrounds (adding light there would just turn white)
function glowBlend() {
  return Renderer.lightBg ? 'source-over' : 'lighter';
}

// Make sure every registered overlay has settings in State
function ensureOverlays() {
  for (const [key, def] of Object.entries(Effects.overlays)) {
    State.overlays[key] = Object.assign(
      { enabled: !!def.defaultEnabled },
      Effects.defaults(def.params),
      State.overlays[key] || {}
    );
  }
}
