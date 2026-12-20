// =====================================================================
// layers.js — creating and managing layers.
//
// A layer = one imported image (or video, see video.js) + its transform + its effect settings.
// Position (x, y) is the image center, in canvas pixels.
// scale = canvas pixels per image pixel (a 2160 px image at 0.5 → 1080 px).
// =====================================================================

let nextLayerId = 1;

// Layer blend modes (canvas composite operations)
const LAYER_BLENDS = {
  'Normal': 'source-over',
  'Screen (black disappears)': 'screen',
  'Multiply (white disappears)': 'multiply',
  'Add (light)': 'lighter',
  'Overlay': 'overlay',
  'Lighten': 'lighten',
  'Darken': 'darken',
  'Difference': 'difference',
};

const Layers = {
  create(img, name, dataURL) {
    const W = State.canvas.w, H = State.canvas.h;
    const fit = Math.min(W / img.width, H / img.height);   // fit inside the canvas
    const L = {
      id: nextLayerId++,
      name,
      dataURL,               // original file, kept so projects can be saved
      src: img,              // original p5.Image
      visible: true,
      x: W / 2, y: H / 2,
      scale: fit,
      opacity: 1,
      brightness: 1,
      usePalette: false,     // map to the palette, or keep original colors (imports start original)
      invert: false,         // swap dark and light (for artwork drawn on white)
      keyBlack: false,       // dark pixels → transparent (for artwork drawn on black)
      blend: 'source-over',  // how the layer mixes with what is below (see LAYER_BLENDS)
      mode: 'plain',         // render mode key (see effects/registry.js)
      params: {},            // settings per render mode: { particles: {...} }
      modifiers: {},         // stackable modifiers (added in later stages)
      // --- runtime caches (not saved) ---
      tinted: null, tintVersion: 0,
      preview: null, previewKey: '',
      cache: {},
    };
    img.loadPixels();
    L.srcOrig = img.pixels;  // original pixels, read once
    L.srcPx = L.srcOrig;     // pixels the effects read (inverted copy when Invert is on)
    L.pxVersion = 0;
    Layers.ensureParams(L);
    Layers.retint(L);
    return L;
  },

  // Fill missing settings with the defaults from the effect's schema
  ensureParams(L) {
    const mode = Effects.modes[L.mode];
    L.params[L.mode] = Object.assign(Effects.defaults(mode.params), L.params[L.mode] || {});
    for (const [key, def] of Object.entries(Effects.modifiers)) {
      L.modifiers[key] = Object.assign({ enabled: false }, Effects.defaults(def.params), L.modifiers[key] || {});
    }
  },

  // Re-apply palette / brightness to the layer's pixels (heavy: run on release)
  retint(L) {
    // Invert: build (once) a copy with dark and light swapped; transparency stays
    if (L.invert && !L.srcInv) {
      const a = L.srcOrig, inv = new Uint8ClampedArray(a.length);
      for (let i = 0; i < a.length; i += 4) {
        inv[i] = 255 - a[i]; inv[i + 1] = 255 - a[i + 1]; inv[i + 2] = 255 - a[i + 2]; inv[i + 3] = a[i + 3];
      }
      L.srcInv = inv;
    }
    const px = L.invert ? L.srcInv : L.srcOrig;
    if (px !== L.srcPx) { L.srcPx = px; L.pxVersion++; }
    L.tinted = Palette.tint(L.srcPx, L.src.width, L.src.height, L.usePalette, L.brightness, L.keyBlack, L.video ? L.tinted : null);
    L.tintVersion++;
  },

  // Image to draw. k = output pixels per canvas pixel (1 = preview, 2 = 2× export).
  // The preview uses a downsized copy so it stays fast.
  imageFor(L, k) {
    if (k > 1 || L.scale >= 0.75) return L.tinted;
    const key = `${L.tintVersion}|${L.scale.toFixed(3)}`;
    if (L.previewKey !== key) {
      const c = L.tinted.get();
      c.resize(Math.max(1, Math.round(L.src.width * L.scale)), Math.max(1, Math.round(L.src.height * L.scale)));
      L.preview = c;
      L.previewKey = key;
    }
    return L.preview;
  },

  bounds(L) {
    const w = L.src.width * L.scale, h = L.src.height * L.scale;
    return { x: L.x - w / 2, y: L.y - h / 2, w, h };
  },

  // Is canvas point (px, py) on a non-transparent pixel of this layer?
  hit(L, px, py) {
    const b = Layers.bounds(L);
    if (px < b.x || py < b.y || px > b.x + b.w || py > b.y + b.h) return false;
    const ix = Math.floor((px - b.x) / L.scale), iy = Math.floor((py - b.y) / L.scale);
    return L.srcPx[(iy * L.src.width + ix) * 4 + 3] > 10;
  },

  // Re-center and fit inside the canvas
  fit(L) {
    const W = State.canvas.w, H = State.canvas.h;
    L.scale = Math.min(W / L.src.width, H / L.src.height);
    L.x = W / 2; L.y = H / 2;
  },

  add(L) {
    State.layers.push(L);
    State.selectedId = L.id;
  },

  remove(L) {
    State.layers = State.layers.filter((l) => l !== L);
    if (State.selectedId === L.id) {
      const top = State.layers[State.layers.length - 1];
      State.selectedId = top ? top.id : null;
    }
  },

  // Copy a layer (same image, same settings), placed just above the original
  duplicate(L) {
    const src = L.video ? VideoLayers.duplicateSource(L) : L.src;
    const D = Layers.create(src, L.name + ' copy', L.dataURL);
    if (L.video) VideoLayers.attach(D, L.video, L.videoName);
    if (L.missingVideo) D.missingVideo = L.missingVideo;
    if (L.text) D.text = Object.assign({}, L.text);
    Object.assign(D, {
      visible: L.visible, x: L.x + 20, y: L.y + 20, scale: L.scale, opacity: L.opacity,
      brightness: L.brightness, usePalette: L.usePalette, invert: L.invert, keyBlack: L.keyBlack, blend: L.blend, mode: L.mode,
      params: JSON.parse(JSON.stringify(L.params)),
      modifiers: JSON.parse(JSON.stringify(L.modifiers)),
    });
    Layers.ensureParams(D);
    Layers.retint(D);
    State.layers.splice(State.layers.indexOf(L) + 1, 0, D);
    State.selectedId = D.id;
    return D;
  },

  move(L, dir) {               // dir +1 = up (toward front), −1 = down
    const a = State.layers, i = a.indexOf(L), j = i + dir;
    if (j < 0 || j >= a.length) return;
    [a[i], a[j]] = [a[j], a[i]];
  },

  retintAll() {
    for (const L of State.layers) Layers.retint(L);
  },
};
