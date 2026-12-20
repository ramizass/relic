// =====================================================================
// ui/panels.js — the two side panels.
//   LayersPanel  (left)   list: select, show/hide, rename, reorder, duplicate, delete
//   Inspector    (right)  two tabs:
//                           Layer  = the selected layer: effect, modifiers, transform, look
//                           Canvas = settings for every layer: format, palette, motion, overlays
//   GlobalPanel           small bridge kept for other files (re-render, export status, readout)
// =====================================================================

const C = Controls;

const ICON = {
  eye: '<svg viewBox="0 0 16 16"><path d="M1.5 8s2.4-4.5 6.5-4.5S14.5 8 14.5 8 12.1 12.5 8 12.5 1.5 8 1.5 8z"/><circle cx="8" cy="8" r="2"/></svg>',
  eyeOff: '<svg viewBox="0 0 16 16"><path d="M2 2l12 12M6.4 3.8A6.6 6.6 0 018 3.5c4.1 0 6.5 4.5 6.5 4.5a11 11 0 01-1.9 2.4M10.5 11.9A6.3 6.3 0 018 12.5C3.9 12.5 1.5 8 1.5 8a11.2 11.2 0 012.7-3.1"/></svg>',
  dup: '<svg viewBox="0 0 16 16"><rect x="5" y="5" width="8" height="8" rx="1.5"/><path d="M3 10.5V4a1 1 0 011-1h6.5"/></svg>',
  del: '<svg viewBox="0 0 16 16"><path d="M3.5 5h9M6.5 5V3.5h3V5M5 5l.6 8h4.8L11 5"/></svg>',
  chevR: '<svg viewBox="0 0 16 16"><path d="M6 4l4 4-4 4"/></svg>',
};

function effectSummary(L) {
  const mods = Object.entries(Effects.modifiers)
    .filter(([k]) => L.modifiers[k] && L.modifiers[k].enabled).map(([, d]) => d.short || d.label);
  return [effectName(L.mode), ...mods].join(' + ');
}

// ---------------------------------------------------------------------
const LayersPanel = {
  root: null,
  renaming: null,      // layer id being renamed
  dragId: null,

  render() {
    const root = this.root || (this.root = document.getElementById('layers'));
    root.innerHTML = '';
    if (!State.layers.length) {
      const n = C.el('div', 'empty-note');
      n.innerHTML = '<b>No layers yet</b>Each image or video you import becomes a layer. Transparent PNGs work best.';
      root.appendChild(n);
      return;
    }
    // Top layer first (like Photoshop / Figma)
    for (const L of [...State.layers].reverse()) root.appendChild(this.row(L));
  },

  row(L) {
    const row = C.el('div', 'layer-row' + (L.id === State.selectedId ? ' selected' : '') + (L.visible ? '' : ' hidden-layer'));
    row.draggable = this.renaming !== L.id;
    row.dataset.id = L.id;
    row.appendChild(C.el('span', 'drag-handle'));
    const img = C.el('img', 'layer-thumb');
    img.src = L.dataURL;
    img.alt = '';
    img.draggable = false;
    row.appendChild(img);

    const text = C.el('div', 'layer-text');
    if (this.renaming === L.id) {
      const inp = C.el('input', 'layer-name-input');
      inp.value = L.name;
      const done = (save) => {
        if (this.renaming !== L.id) return;
        if (save && inp.value.trim()) L.name = inp.value.trim();
        this.renaming = null;
        App.refresh();
      };
      inp.addEventListener('keydown', (e) => {
        e.stopPropagation();
        if (e.key === 'Enter') done(true);
        if (e.key === 'Escape') done(false);
      });
      inp.addEventListener('blur', () => done(true));
      inp.addEventListener('click', (e) => e.stopPropagation());
      text.appendChild(inp);
      setTimeout(() => { inp.focus(); inp.select(); }, 0);
    } else {
      const nm = C.el('span', 'layer-name', L.name);
      nm.title = 'Double-click to rename';
      text.appendChild(nm);
    }
    text.appendChild(C.el('span', 'layer-effect', effectSummary(L)));
    row.appendChild(text);

    const acts = C.el('span', 'row-actions');
    const iconBtn = (parent, svg, title, fn, cls) => {
      const b = C.el('button', 'row-icon ' + (cls || ''));
      b.innerHTML = svg;
      b.title = title;
      b.addEventListener('click', (e) => { e.stopPropagation(); fn(); });
      parent.appendChild(b);
      return b;
    };
    iconBtn(acts, ICON.dup, 'Duplicate (Ctrl+D)', () => { Layers.duplicate(L); App.refresh(); });
    iconBtn(acts, ICON.del, 'Delete (Del)', () => App.deleteLayer(L));
    row.appendChild(acts);
    iconBtn(row, L.visible ? ICON.eye : ICON.eyeOff, L.visible ? 'Hide (H)' : 'Show (H)',
            () => { L.visible = !L.visible; App.refresh(); }, L.visible ? '' : 'off');

    row.addEventListener('click', () => App.select(L));
    row.addEventListener('dblclick', (e) => { if (e.target.closest('.row-icon')) return; this.startRename(L); });
    row.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      App.select(L);
      ContextMenu.open(e.clientX, e.clientY, [
        { label: 'Rename', key: 'Double-click', action: () => this.startRename(L) },
        { label: 'Duplicate', key: 'Ctrl D', action: () => { Layers.duplicate(L); App.refresh(); } },
        { label: L.visible ? 'Hide' : 'Show', key: 'H', action: () => { L.visible = !L.visible; App.refresh(); } },
        { label: 'Fit to canvas', action: () => { Layers.fit(L); App.refresh(); } },
        '—',
        { label: 'Delete', key: 'Del', danger: true, action: () => App.deleteLayer(L) },
      ]);
    });

    // --- drag to reorder ---
    row.addEventListener('dragstart', (e) => {
      this.dragId = L.id;
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/x-relic-layer', String(L.id));
    });
    row.addEventListener('dragend', () => { this.dragId = null; this.clearMarks(); });
    row.addEventListener('dragover', (e) => {
      if (this.dragId == null) return;
      e.preventDefault();
      e.stopPropagation();
      const r = row.getBoundingClientRect();
      const before = e.clientY < r.top + r.height / 2;
      this.clearMarks();
      row.classList.add(before ? 'drop-before' : 'drop-after');
    });
    row.addEventListener('drop', (e) => {
      if (this.dragId == null) return;
      e.preventDefault();
      e.stopPropagation();
      const before = row.classList.contains('drop-before');
      this.reorder(this.dragId, L.id, before);
      this.dragId = null;
    });
    return row;
  },

  clearMarks() {
    if (!this.root) return;
    this.root.querySelectorAll('.drop-before, .drop-after').forEach((r) => r.classList.remove('drop-before', 'drop-after'));
  },

  // The list shows top first, State.layers is bottom first
  reorder(dragId, targetId, before) {
    if (dragId === targetId) { this.clearMarks(); return; }
    const shown = [...State.layers].reverse();
    const moving = shown.find((l) => l.id === dragId);
    const rest = shown.filter((l) => l.id !== dragId);
    let i = rest.findIndex((l) => l.id === targetId);
    if (!before) i += 1;
    rest.splice(i, 0, moving);
    State.layers = rest.reverse();
    App.refresh();
  },

  startRename(L) { this.renaming = L.id; this.render(); },
};

// ---------------------------------------------------------------------
const Inspector = {
  root: null,
  folds: new Set(),        // open 'Advanced' groups, by effect ('adv:track', …)
  xyInputs: null,

  render() {
    const root = this.root || (this.root = document.getElementById('inspector'));
    const scroll = root.scrollTop;
    root.innerHTML = '';
    this.xyInputs = null;
    document.getElementById('tab-layer').classList.toggle('on', App.scope === 'layer');
    document.getElementById('tab-poster').classList.toggle('on', App.scope === 'poster');
    if (App.scope === 'poster') this.renderPoster(root);
    else this.renderLayer(root);
    root.scrollTop = scroll;
  },

  header(root, title, sub) {
    const h = C.el('div', 'sel-header');
    h.append(C.el('div', 'title', title), C.el('div', 'sub', sub));
    root.appendChild(h);
    this.lastHeader = h;
  },

  // ---------------- Layer tab ----------------
  // Order like Figma's design panel: Transform → Appearance → Effect → Modifiers
  renderLayer(root) {
    const L = selectedLayer();
    if (!L) {
      const n = C.el('div', 'empty-note');
      n.innerHTML = State.layers.length
        ? '<b>No layer selected</b>Click a layer in the list or on the poster to edit it.'
        : '<b>Nothing to edit yet</b>Import images or videos first. Each one becomes a layer you can give an effect.';
      root.appendChild(n);
      const row = C.el('div', 'empty-note');
      C.button(row, 'Canvas settings →', () => App.setScope('poster'), 'link');
      root.appendChild(row);
      return;
    }
    const index = State.layers.length - State.layers.indexOf(L);
    const kind = L.text ? 'text' : L.video ? `video ${L.src.width} × ${L.src.height} · ${L.video.duration.toFixed(1)} s`
      : L.missingVideo ? 'video · not connected' : `image ${L.src.width} × ${L.src.height}`;
    this.header(root, L.name, `Layer ${String(index).padStart(2, '0')} · ${kind}`);
    if (L.missingVideo) C.helper(this.lastHeader, `This video is not connected, so the layer shows a still frame. Import “${L.missingVideo}” again to reconnect it.`);

    // Text (text layers only) — any change re-draws the text, effects stay
    if (L.text) {
      const T = L.text, redraw = () => Texts.updateSoon(L);
      const tx = C.panel(root, 'Text');
      const ta = C.el('textarea', 'text-input');
      ta.value = T.content;
      ta.rows = Math.min(6, Math.max(2, T.content.split('\n').length + 1));
      ta.addEventListener('input', () => { T.content = ta.value; redraw(); });
      ta.addEventListener('keydown', (e) => e.stopPropagation());       // typing is not a shortcut
      tx.appendChild(ta);
      C.select(tx, T, 'font', 'Font', TEXT_FONTS, redraw);
      C.select(tx, T, 'weight', 'Weight', TEXT_WEIGHTS, redraw);
      const tg = C.grid(tx);
      C.field(tg, T, 'size', { label: 'Size (px)', short: 'Size', min: 8, max: 600, step: 1, per: 1 }, redraw);
      C.field(tg, T, 'tracking', { label: 'Letter spacing', short: 'Spacing', min: -0.15, max: 0.5, step: 0.01 }, redraw);
      C.field(tg, T, 'leading', { label: 'Line height', short: 'Leading', min: 0.7, max: 2.5, step: 0.05 }, redraw);
      C.select(tx, T, 'align', 'Align', { 'Left': 'left', 'Center': 'center', 'Right': 'right' }, redraw);
      C.color(tx, T, 'color', 'Colour', () => { redraw(); History.commitSoon(); });
    }

    // Transform — position is the offset from the canvas centre
    const W = State.canvas.w, H = State.canvas.h;
    // Scale 100% = fits the canvas (images, videos) or the size it was typed at (text)
    const fitScale = L.text ? 1 : Math.min(W / L.src.width, H / L.src.height);
    const tr = C.panel(root, 'Transform', {
      action: 'Fit', actionTitle: 'Centre and fit to the canvas',
      onAction: () => { Layers.fit(L); this.render(); History.commitSoon(); },
    });
    const pos = {
      get x() { return Math.round(L.x - W / 2); }, set x(v) { L.x = W / 2 + v; },
      get y() { return Math.round(L.y - H / 2); }, set y(v) { L.y = H / 2 + v; },
      get pct() { return Math.round((L.scale / fitScale) * 100); }, set pct(v) { L.scale = fitScale * v / 100; },
    };
    const tg = C.grid(tr);
    this.xyInputs = {
      x: C.field(tg, pos, 'x', { label: 'X (from centre)', short: 'X', min: -W, max: W, step: 1, per: 1 }),
      y: C.field(tg, pos, 'y', { label: 'Y (from centre)', short: 'Y', min: -H, max: H, step: 1, per: 1 }),
    };
    C.field(tg, pos, 'pct', { label: 'Scale', min: 10, max: 400, step: 1, unit: '%' });

    // Appearance
    const ap = C.panel(root, 'Appearance');
    const ag = C.grid(ap);
    C.field(ag, L, 'opacity', { label: 'Opacity', min: 0, max: 1, step: 0.05 });
    C.field(ag, L, 'brightness', { label: 'Brightness', short: 'Bright', min: 0, max: 2, step: 0.05, heavy: true }, () => Layers.retint(L));
    C.select(ap, L, 'blend', 'Blend', LAYER_BLENDS);
    const ag2 = C.grid(ap);
    C.cell(ag2, L, 'usePalette', 'Palette', () => Layers.retint(L));
    C.cell(ag2, L, 'invert', 'Invert', () => Layers.retint(L));
    C.cell(ag2, L, 'keyBlack', 'Black → clear', () => Layers.retint(L));

    // Effect
    const mode = Effects.modes[L.mode];
    const info = EFFECT_INFO[L.mode] || {};
    const ef = C.panel(root, 'Effect', {
      onAction: () => { L.params[L.mode] = Effects.defaults(mode.params); this.render(); History.commitSoon(); },
    });
    const card = C.el('div', 'effect-card');
    const th = C.el('div', 'thumb');
    th.innerHTML = Thumbs.svg(L.mode, 44, 44);
    const txt = C.el('div', 'txt');
    txt.append(C.el('div', 'name', effectName(L.mode)));
    if (info.desc) txt.appendChild(C.el('div', 'mods', info.desc));
    const change = C.button(null, 'Change', () => Overlay.toggle(card, () => EffectPicker.open(L, card)));
    card.append(th, txt, change);
    card.addEventListener('click', (e) => { if (e.target === card || e.target.closest('.thumb, .txt')) change.click(); });
    ef.appendChild(card);
    if (info.helper) C.helper(ef, info.helper);
    if (Object.keys(mode.params).length) C.schema(ef, mode.params, L.params[L.mode], null, PARAM_GROUPS[L.mode], this.folds, 'adv:' + L.mode);

    // Modifiers — only the ones switched on show their settings
    const mm = Object.entries(Effects.modifiers);
    if (mm.length) {
      const ms = C.panel(root, 'Modifiers');
      for (const [key, def] of mm) {
        const p = L.modifiers[key];
        C.toggle(ms, p, 'enabled', def.label, () => { this.render(); LayersPanel.render(); });
        if (p.enabled) {
          const sub = C.el('div', 'mod-body');
          ms.appendChild(sub);
          C.schema(sub, def.params, p, null, PARAM_GROUPS[key], this.folds, 'adv:' + key);
          const r = C.el('div');
          C.button(r, 'Reset ' + (def.short || def.label).toLowerCase(), () => {
            L.modifiers[key] = Object.assign({ enabled: true }, Effects.defaults(def.params));
            this.render(); History.commitSoon();
          }, 'link');
          sub.appendChild(r);
        }
      }
    }
  },

  // Called while dragging on the canvas: update only the X / Y fields
  syncPosition() {
    if (!selectedLayer() || !this.xyInputs) return;
    this.xyInputs.x._show();
    this.xyInputs.y._show();
  },

  // ---------------- Canvas tab ----------------
  renderPoster(root) {
    this.header(root, 'Canvas', 'Applies to every layer');

    // Format
    const cv = C.panel(root, 'Format');
    const preset = { v: Object.keys(CANVAS_PRESETS).find((k) =>
      CANVAS_PRESETS[k][0] === State.canvas.w && CANVAS_PRESETS[k][1] === State.canvas.h) || '' };
    const opts = {};
    for (const k of Object.keys(CANVAS_PRESETS)) opts[k] = k;
    if (!preset.v) opts[`Custom — ${State.canvas.w} × ${State.canvas.h}`] = '';
    C.select(cv, preset, 'v', 'Size', opts, () => { if (preset.v) App.setCanvasSize(...CANVAS_PRESETS[preset.v]); });
    C.select(cv, State.background, 'mode', 'Background', {
      'Palette shadow': 'palette', 'Custom colour': 'custom', 'Transparent': 'transparent',
    }, () => { App.updateBackgroundView(); this.render(); });
    if (State.background.mode === 'custom') C.color(cv, State.background, 'color', 'Colour');
    if (State.background.mode === 'transparent') C.helper(cv, 'PNG keeps the transparency. MP4 can’t, so it uses the palette shadow colour.');

    // Palette
    const pa = C.panel(root, 'Palette');
    const pb = C.el('button', 'palette-btn');
    pb.append(swatchesEl(State.palette), C.el('span', 'name', currentPaletteName()), C.svg(ICON.chevR));
    pb.addEventListener('click', () => Overlay.toggle(pb, () => PalettePopover.open(pb)));
    pa.appendChild(pb);

    // Motion
    const mo = C.panel(root, 'Motion', { onAction: () => {
      Object.assign(State.signal, { loopSeconds: 8, snrMin: 3, snrMax: 24 }); State.frame = 0; this.render(); History.commitSoon();
    } });
    const presets = { low: [16, 28], mid: [3, 24], exp: [0, 18] };
    const cur = Object.keys(presets).find((k) => presets[k][0] === State.signal.snrMin && presets[k][1] === State.signal.snrMax) || 'custom';
    const mp = { v: cur };
    const mopts = { 'Low motion — living poster': 'low', 'Balanced': 'mid', 'Experimental': 'exp' };
    if (cur === 'custom') mopts['Custom'] = 'custom';
    C.select(mo, mp, 'v', 'Preset', mopts, () => {
      if (!presets[mp.v]) return;
      [State.signal.snrMin, State.signal.snrMax] = presets[mp.v];
      this.render();
    });
    const s = State.signal;
    const snr = {   // low end can't pass the high end, and the other way round
      get lo() { return s.snrMin; }, set lo(v) { s.snrMin = Math.min(v, s.snrMax); },
      get hi() { return s.snrMax; }, set hi(v) { s.snrMax = Math.max(v, s.snrMin); },
    };
    const mg = C.grid(mo);
    C.field(mg, snr, 'lo', { label: 'SNR at its noisiest (dB)', short: 'SNR low', min: 0, max: 30, step: 1, unit: ' dB' }, () => this.refreshPreset());
    C.field(mg, snr, 'hi', { label: 'SNR at its clearest (dB)', short: 'SNR high', min: 0, max: 30, step: 1, unit: ' dB' }, () => this.refreshPreset());
    const vm = VideoLayers.master();
    if (vm) C.helper(mo, `Loop length follows the longest video (${vm.name}): ${s.loopSeconds.toFixed(1)} s.`);
    else C.field(mg, s, 'loopSeconds', { label: 'Loop length', short: 'Loop', min: 2, max: 16, step: 1, unit: ' s' }, () => { State.frame = 0; });
    C.helper(mo, 'Lower SNR = noisier. The poster moves between the two values once per loop.');

    // Overlays
    const ov = C.panel(root, 'Overlays');
    for (const [key, def] of Object.entries(Effects.overlays)) {
      const p = State.overlays[key];
      C.toggle(ov, p, 'enabled', def.label, () => this.render());
      if (p.enabled) {
        const sub = C.el('div', 'mod-body');
        ov.appendChild(sub);
        C.schema(sub, def.params, p, null, PARAM_GROUPS[key], this.folds, 'adv:' + key);
        const r = C.el('div');
        C.button(r, 'Reset ' + def.label.split(' ')[0].toLowerCase(), () => {
          Object.assign(p, Effects.defaults(def.params)); this.render(); History.commitSoon();
        }, 'link');
        sub.appendChild(r);
      }
    }
  },

  // Re-render once the user stops changing SNR, so the Preset menu shows "Custom" when needed
  refreshPreset() {
    clearTimeout(this._pt);
    this._pt = setTimeout(() => { if (App.scope === 'poster' && !document.body.classList.contains('scrubbing')) this.render(); }, 600);
  },
};

// ---------------------------------------------------------------------
// Bridge used by io.js / history.js / export.js
const GlobalPanel = {
  render() { Inspector.render(); },
  setStatus(msg, busy, fraction) { ExportDialog.status(msg, busy, fraction); },
  updateReadout(snr) { App.updatePlayback(snr); },
};
