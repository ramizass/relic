// =====================================================================
// effects/zoom.js — modifier "Slow zoom".
//
// The "Ken Burns" move: a slow push-in or drift that makes a still photo
// feel alive. "Breathe" goes in and back out once per loop, so the loop
// stays seamless; "Zoom in" / "Zoom out" go one way and jump back at the
// end of the loop. The layer is cropped to its own frame, like a camera
// moving inside it.
// =====================================================================

Effects.registerModifier('zoom', {
  label: 'Slow zoom',
  short: 'Zoom',
  params: {
    motion: { label: 'Motion', type: 'select', options: { 'Breathe (seamless)': 'breathe', 'Zoom in': 'in', 'Zoom out': 'out' }, default: 'breathe' },
    amount: { label: 'Zoom', type: 'range', min: 0, max: 0.6, step: 0.01, default: 0.15 },
    focusX: { label: 'Focus X', type: 'range', min: -1, max: 1, step: 0.05, default: 0 },
    focusY: { label: 'Focus Y', type: 'range', min: -1, max: 1, step: 0.05, default: 0 },
    crop:   { label: 'Crop to frame', type: 'check', default: true },
  },

  // Applied to the drawing context before the layer's effect draws
  transform(fx, p, L, ctx) {
    const b = Layers.bounds(L);
    const t = fx.t, smooth = (x) => x * x * (3 - 2 * x);
    const e = p.motion === 'in' ? smooth(t) : p.motion === 'out' ? 1 - smooth(t) : 0.5 - 0.5 * Math.cos(Math.PI * 2 * t);
    const s = 1 + p.amount * e;
    const cx = b.x + b.w / 2 * (1 + p.focusX), cy = b.y + b.h / 2 * (1 + p.focusY);   // zoom toward the focus point
    if (p.crop) { ctx.beginPath(); ctx.rect(b.x, b.y, b.w, b.h); ctx.clip(); }
    ctx.translate(cx, cy);
    ctx.scale(s, s);
    ctx.translate(-cx, -cy);
  },
});
