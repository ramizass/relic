// =====================================================================
// effects/linescreen.js — modifier "Line screen".
//
// A CRT tube draws its picture through fine stripes (an aperture grille),
// so the image breaks into thin lines with dark gaps between them.
// This modifier cuts those gaps out of the layer. It works on any effect.
// =====================================================================

Effects.registerModifier('linescreen', {
  label: 'Line screen',
  short: 'Lines',
  params: {
    direction: { label: 'Direction', type: 'select', options: { 'Vertical': 'v', 'Horizontal': 'h' }, default: 'v' },
    pitch:     { label: 'Pitch (px)', type: 'range', min: 2, max: 16, step: 0.5, default: 4 },
    gap:       { label: 'Gap', type: 'range', min: 0.1, max: 0.8, step: 0.05, default: 0.45 },
    strength:  { label: 'Strength', type: 'range', min: 0, max: 1, step: 0.05, default: 0.85 },
  },

  // One stripe tile, rebuilt only when its size changes
  tile(P, gapPx, vertical) {
    const key = `${P}|${gapPx}|${vertical}`;
    if (this._tile && this._tile.key === key) return this._tile.canvas;
    const c = document.createElement('canvas');
    c.width = vertical ? P : 1;
    c.height = vertical ? 1 : P;
    const t = c.getContext('2d');
    t.fillStyle = '#000';
    if (vertical) t.fillRect(P - gapPx, 0, gapPx, 1);
    else t.fillRect(0, P - gapPx, 1, gapPx);
    this._tile = { key, canvas: c };
    return c;
  },

  // Edits the layer's own pixels before it is placed
  process(fx, buf, p) {
    if (p.strength <= 0) return;
    const P = Math.max(2, Math.round(p.pitch * fx.k));
    const gapPx = Math.max(1, Math.round(P * p.gap));
    const ctx = buf.drawingContext;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'destination-out';      // cut the gaps out of the layer
    ctx.globalAlpha = p.strength;
    ctx.fillStyle = ctx.createPattern(this.tile(P, gapPx, p.direction === 'v'), 'repeat');
    ctx.fillRect(0, 0, buf.width, buf.height);
    ctx.restore();
  },
});
