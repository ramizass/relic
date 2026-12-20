// =====================================================================
// history.js — undo / redo.
//
// After every change (a slider released, a checkbox, a layer moved…) the
// project's settings are saved as a small text snapshot. Images are not
// copied: layers are remembered by id, so undo is cheap.
//   Ctrl+Z = undo     Ctrl+Shift+Z or Ctrl+Y = redo
// =====================================================================

const History = {
  stack: [],
  index: -1,
  limit: 80,
  registry: new Map(),     // layer id → layer object (keeps deleted layers restorable)
  applying: false,
  dirty: false,            // true when there are changes since the last save/open

  snapshot() {
    return JSON.stringify({
      canvas: State.canvas, background: State.background, palette: State.palette,
      signal: State.signal, overlays: State.overlays, selectedId: State.selectedId,
      layers: State.layers.map((L) => ({
        id: L.id, name: L.name, visible: L.visible, x: L.x, y: L.y, scale: L.scale,
        opacity: L.opacity, brightness: L.brightness, usePalette: L.usePalette,
        invert: L.invert, keyBlack: L.keyBlack, blend: L.blend,
        mode: L.mode, params: L.params, modifiers: L.modifiers, text: L.text,
      })),
    });
  },

  commit() {
    if (this.applying) return;
    for (const L of State.layers) this.registry.set(L.id, L);
    const s = this.snapshot();
    if (this.stack[this.index] === s) return;
    this.stack = this.stack.slice(0, this.index + 1);
    this.stack.push(s);
    if (this.stack.length > this.limit) this.stack.shift();
    this.index = this.stack.length - 1;
    // Selecting a layer is remembered for undo, but it is not an unsaved change
    const content = s.replace(/"selectedId":[^,]*,/, '');
    if (this._content !== undefined && content !== this._content) this.dirty = true;
    this._content = content;
    this.updateButtons();
  },

  // Many small events often arrive together → save once they settle
  commitSoon() {
    clearTimeout(this._t);
    this._t = setTimeout(() => History.commit(), 250);
  },

  // Start fresh (after opening a project)
  reset() {
    this.stack = [];
    this.index = -1;
    this.commit();
    this.dirty = false;
  },

  undo() { if (this.index > 0) { this.index--; this.apply(this.stack[this.index]); } },
  redo() { if (this.index < this.stack.length - 1) { this.index++; this.apply(this.stack[this.index]); } },

  apply(json) {
    this.applying = true;
    const d = JSON.parse(json);
    if (d.canvas.w !== State.canvas.w || d.canvas.h !== State.canvas.h) App.setCanvasSize(d.canvas.w, d.canvas.h, true);
    const paletteChanged = JSON.stringify(State.palette) !== JSON.stringify(d.palette);
    Object.assign(State.background, d.background);
    Object.assign(State.palette, d.palette);
    Object.assign(State.signal, d.signal);
    State.overlays = d.overlays;
    if (paletteChanged) Palette.rebuild();
    State.layers = d.layers.map((s) => {
      const L = this.registry.get(s.id);
      const retint = paletteChanged || L.brightness !== s.brightness || L.usePalette !== s.usePalette ||
                     L.invert !== s.invert || L.keyBlack !== s.keyBlack;
      const textChanged = JSON.stringify(L.text) !== JSON.stringify(s.text);
      Object.assign(L, s);
      if (textChanged && L.text) Texts.update(L);
      else if (retint) Layers.retint(L);
      return L;
    });
    State.selectedId = d.selectedId;
    const right = document.getElementById('right');
    const scroll = right.scrollTop;
    App.updateBackgroundView();
    GlobalPanel.render();
    App.refresh();
    right.scrollTop = scroll;
    this.dirty = true;
    this.applying = false;
    this.updateButtons();
  },

  updateButtons() {
    const u = document.getElementById('btn-undo'), r = document.getElementById('btn-redo');
    if (u) u.disabled = this.index <= 0;
    if (r) r.disabled = this.index >= this.stack.length - 1;
  },
};
