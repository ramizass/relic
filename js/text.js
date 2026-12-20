// =====================================================================
// text.js — text layers.
//
// A text layer is drawn into an image once (whenever the text or its style
// changes), and from then on it is a normal layer: every effect, modifier,
// blend mode and the palette work on it like on a photo.
// L.text = { content, font, weight, size, color, align, tracking, leading }
// =====================================================================

const TEXT_FONTS = { 'Instrument Sans': 'Instrument Sans', 'IBM Plex Mono': 'IBM Plex Mono' };
const TEXT_WEIGHTS = { 'Regular': 400, 'Medium': 500, 'Bold': 700 };

const Texts = {
  defaults() {
    return { content: 'Your text', font: 'Instrument Sans', weight: 500, size: 120, color: '#efe9dc',
             align: 'left', tracking: -0.02, leading: 1.05 };
  },

  css(T) { return `${T.weight} ${T.size}px "${T.font}"`; },

  // Wait for the font (max 1.5 s) so the first render doesn't use a fallback
  async ready(T) {
    if (!document.fonts || !document.fonts.load) return;
    await Promise.race([document.fonts.load(this.css(T), T.content || 'A'), new Promise((r) => setTimeout(r, 1500))]);
  },

  // Draw the text into a new p5.Image, just big enough to hold it
  image(T) {
    const lines = String(T.content || ' ').split('\n');
    const m = document.createElement('canvas').getContext('2d');
    m.font = this.css(T);
    if ('letterSpacing' in m) m.letterSpacing = (T.tracking * T.size) + 'px';
    const widths = lines.map((l) => m.measureText(l || ' ').width);
    const pad = Math.ceil(T.size * 0.25);
    const lineH = T.size * T.leading;
    const w = Math.max(2, Math.ceil(Math.max(...widths)) + pad * 2);
    const h = Math.max(2, Math.ceil(lineH * (lines.length - 1) + T.size * 1.25) + pad * 2);
    const img = createImage(w, h);
    const g = img.canvas.getContext('2d');
    g.font = this.css(T);
    if ('letterSpacing' in g) g.letterSpacing = (T.tracking * T.size) + 'px';
    g.fillStyle = T.color;
    g.textBaseline = 'alphabetic';
    lines.forEach((l, i) => {
      const x = T.align === 'center' ? (w - widths[i]) / 2 : T.align === 'right' ? w - pad - widths[i] : pad;
      g.fillText(l, x, pad + T.size * 0.95 + i * lineH);
    });
    return img;
  },

  // New text layer in the middle of the canvas
  async create() {
    const T = this.defaults();
    await this.ready(T);
    const img = this.image(T);
    const L = Layers.create(img, 'Text', img.canvas.toDataURL('image/png'));
    L.text = T;
    L.scale = 1;
    return L;
  },

  // Re-draw after an edit; the layer keeps its centre, scale and effect
  async update(L) {
    await this.ready(L.text);
    const img = this.image(L.text);
    L.src = img;
    img.loadPixels();
    L.srcOrig = img.pixels;
    L.srcInv = null;
    L.srcPx = null;
    L.cache = {};
    L.preview = null; L.previewKey = '';
    L.dataURL = img.canvas.toDataURL('image/png');
    Layers.retint(L);
    LayersPanel.render();
  },

  // Edits arrive per keystroke: re-draw at most every 120 ms
  updateSoon(L) {
    clearTimeout(L._textTimer);
    L._textTimer = setTimeout(() => this.update(L), 120);
  },
};
