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
  folds: new Set(),        // open fold-away sections ('Transform', 'Appearance')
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
  },

  fold(root, title, build) {
    const open = this.folds.has(title);
    const f = C.el('div', 'fold' + (open ? ' open' : ''));
    f.append(C.el('span', '', title), C.svg(ICON.chevR));
    f.addEventListener('click', () => {
      if (this.folds.has(title)) this.folds.delete(title); else this.folds.add(title);
      this.render();
    });
    root.appendChild(f);
    if (open) build(C.section(root, '', {}));
  },

  // ---------------- Layer tab ----------------
  renderLayer(root) {
    const L = selectedLayer();
    if (!L) {
      const n = C.el('div', 'empty-note');
      n.style.padding = '0';
      n.innerHTML = State.layers.length
        ? '<b>No layer selected</b>Click a layer in the list or on the poster to edit it.'
        : '<b>Nothing to edit yet</b>Import images or videos first. Each one becomes a layer you can give an effect.';
      root.appendChild(n);
      const row = C.el('div');
      C.button(row, 'Canvas settings →', () => App.setScope('poster'), 'link');
      root.appendChild(row);
      return;
    }
    const index = State.layers.length - State.layers.indexOf(L);
    const kind = L.video ? `video ${L.src.width} × ${L.src.height} · ${L.video.duration.toFixed(1)} s`
      : L.missingVideo ? 'video · not connected' : `image ${L.src.width} × ${L.src.height}`;
    this.header(root, L.name, `Layer ${String(index).padStart(2, '0')} · ${kind}`);
    if (L.missingVideo) C.helper(root, `This video is not connected, so the layer shows a still frame. Import “${L.missingVideo}” again to reconnect it.`);

    // Effect card
    const card = C.el('div', 'effect-card');
    const th = C.el('div', 'thumb');
    th.innerHTML = Thumbs.svg(L.mode, 44, 44);
    const txt = C.el('div', 'txt');
    txt.append(C.el('div', 'lbl', 'EFFECT'), C.el('div', 'name', effectName(L.mode)));
    const mods = effectSummary(L).split(' + ').slice(1);
    if (mods.length) txt.appendChild(C.el('div', 'mods', '+ ' + mods.join(' + ')));
    const change = C.button(null, 'Change', () => Overlay.toggle(card, () => EffectPicker.open(L, card)));
    card.append(th, txt, change);
    card.addEventListener('click', (e) => { if (e.target === card || e.target.closest('.thumb, .txt')) change.click(); });
    root.appendChild(card);

    // Effect settings
    const info = EFFECT_INFO[L.mode] || {};
    const mode = Effects.modes[L.mode];
    const es = C.section(root, `${effectName(L.mode)} settings`, {
      onAction: () => { L.params[L.mode] = Effects.defaults(mode.params); this.render(); History.commitSoon(); },
    });
    if (info.helper) C.helper(es, info.helper);
    if (Object.keys(mode.params).length) C.fromSchema(es, mode.params, L.params[L.mode]);
    else C.helper(es, 'This effect has no settings.');

    // Modifiers
    const mm = Object.entries(Effects.modifiers);
    if (mm.length) {
      const ms = C.section(root, 'Modifiers', { cls: 'tight' });
      C.helper(ms, 'Stack on top of the effect.');
      for (const [key, def] of mm) {
        const p = L.modifiers[key];
        C.toggle(ms, p, 'enabled', def.label, () => { this.render(); LayersPanel.render(); });
        if (p.enabled) {
          const sub = C.section(ms, '', { cls: 'indent' });
          C.fromSchema(sub, def.params, p);
          const r = C.el('div');
          C.button(r, 'Reset ' + (def.short || def.label).toLowerCase(), () => {
            L.modifiers[key] = Object.assign({ enabled: true }, Effects.defaults(def.params));
            this.render(); History.commitSoon();
          }, 'link');
          sub.appendChild(r);
        }
      }
    }

    // Transform (fold-away)
    const W = State.canvas.w, H = State.canvas.h;
    this.fold(root, 'Transform', (g) => {
      const xy = C.el('div', 'xy');
      const field = (k) => {
        const lab = C.el('label');
        lab.appendChild(C.el('span', '', k.toUpperCase()));
        const inp = C.el('input');
        inp.type = 'text';
        inp.inputMode = 'numeric';
        inp.value = Math.round(L[k] - (k === 'x' ? W / 2 : H / 2));
        inp.title = 'Offset from the center, in pixels';
        const commit = () => {
          const v = parseFloat(inp.value);
          if (!isNaN(v)) { L[k] = (k === 'x' ? W / 2 : H / 2) + v; History.commitSoon(); }
          inp.value = Math.round(L[k] - (k === 'x' ? W / 2 : H / 2));
        };
        inp.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') inp.blur(); });
        inp.addEventListener('blur', commit);
        lab.appendChild(inp);
        xy.appendChild(lab);
        return inp;
      };
      this.xyInputs = { x: field('x'), y: field('y') };
      g.appendChild(xy);
      const fitScale = Math.min(W / L.src.width, H / L.src.height);
      const sc = { pct: Math.round((L.scale / fitScale) * 100) };
      C.slider(g, sc, 'pct', { label: 'Scale', min: 10, max: 400, step: 1, unit: '%' }, () => { L.scale = fitScale * sc.pct / 100; });
      const r = C.el('div');
      C.button(r, 'Fit to canvas', () => { Layers.fit(L); this.render(); History.commitSoon(); }, 'link');
      g.appendChild(r);
    });

    // Appearance (fold-away)
    this.fold(root, 'Appearance', (g) => {
      C.slider(g, L, 'opacity', { label: 'Opacity', min: 0, max: 1, step: 0.05 });
      C.slider(g, L, 'brightness', { label: 'Brightness', min: 0, max: 2, step: 0.05, heavy: true }, () => Layers.retint(L));
      C.select(g, L, 'blend', 'Blend', LAYER_BLENDS);
      C.toggle(g, L, 'usePalette', 'Map to palette', () => Layers.retint(L));
      C.toggle(g, L, 'invert', 'Invert (art on white)', () => Layers.retint(L));
      C.toggle(g, L, 'keyBlack', 'Black → transparent', () => Layers.retint(L));
    });
  },

  // Called while dragging on the canvas: update only the X / Y fields
  syncPosition() {
    const L = selectedLayer();
    if (!L || !this.xyInputs) return;
    this.xyInputs.x.value = Math.round(L.x - State.canvas.w / 2);
    this.xyInputs.y.value = Math.round(L.y - State.canvas.h / 2);
  },

  // ---------------- Canvas tab ----------------
  renderPoster(root) {
    this.header(root, 'Canvas', 'Applies to every layer');

    // Canvas
    const cv = C.section(root, 'Format', { cls: 'tight' });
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
    const pa = C.section(root, 'Palette', { cls: 'tight' });
    const pb = C.el('button', 'palette-btn');
    pb.append(swatchesEl(State.palette), C.el('span', 'name', currentPaletteName()), C.svg(ICON.chevR));
    pb.addEventListener('click', () => Overlay.toggle(pb, () => PalettePopover.open(pb)));
    pa.appendChild(pb);

    // Motion
    const mo = C.section(root, 'Motion', { cls: 'tight', onAction: () => {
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
    const vm = VideoLayers.master();
    if (vm) C.helper(mo, `Loop length follows the longest video (${vm.name}): ${State.signal.loopSeconds.toFixed(1)} s.`);
    else C.slider(mo, State.signal, 'loopSeconds', { label: 'Loop length', min: 2, max: 16, step: 1, unit: ' s' }, () => { State.frame = 0; });
    this.snrRange(mo);

    // Overlays
    const ov = C.section(root, 'Overlays', { cls: 'tight' });
    C.helper(ov, 'Drawn over (or behind) the whole poster.');
    for (const [key, def] of Object.entries(Effects.overlays)) {
      const p = State.overlays[key];
      C.toggle(ov, p, 'enabled', def.label, () => this.render());
      if (p.enabled) {
        const sub = C.section(ov, '', { cls: 'indent' });
        C.fromSchema(sub, def.params, p);
        const r = C.el('div');
        C.button(r, 'Reset ' + def.label.split(' ')[0].toLowerCase(), () => {
          Object.assign(p, Effects.defaults(def.params)); this.render(); History.commitSoon();
        }, 'link');
        sub.appendChild(r);
      }
    }
  },

  // Two-thumb slider for the SNR range
  snrRange(parent) {
    const s = State.signal, MIN = 0, MAX = 30;
    const wrap = C.el('div', 'slider');
    const row = C.el('div', 'ctl-row');
    row.appendChild(C.el('span', 'label', 'Signal (SNR)'));
    const val = C.el('span', 'num');
    row.appendChild(val);
    const dual = C.el('div', 'dual');
    const track = C.el('div', 'track'), fill = C.el('div', 'fill');
    const a = C.el('input'), b = C.el('input');
    for (const [inp, v] of [[a, s.snrMin], [b, s.snrMax]]) Object.assign(inp, { type: 'range', min: MIN, max: MAX, step: 1, value: v });
    const show = () => {
      const lo = Math.min(+a.value, +b.value), hi = Math.max(+a.value, +b.value);
      val.textContent = `${lo} – ${hi} dB`;
      fill.style.left = (lo / MAX * 100) + '%';
      fill.style.width = ((hi - lo) / MAX * 100) + '%';
    };
    const apply = () => { s.snrMin = Math.min(+a.value, +b.value); s.snrMax = Math.max(+a.value, +b.value); show(); };
    a.addEventListener('input', apply);
    b.addEventListener('input', apply);
    a.addEventListener('change', () => this.render());
    b.addEventListener('change', () => this.render());
    show();
    dual.append(track, fill, a, b);
    wrap.append(row, dual);
    parent.appendChild(wrap);
    C.helper(parent, 'Lower = noisier. The poster moves between these two values each loop.');
  },
};

// ---------------------------------------------------------------------
// Bridge used by io.js / history.js / export.js
const GlobalPanel = {
  render() { Inspector.render(); },
  setStatus(msg, busy, fraction) { ExportDialog.status(msg, busy, fraction); },
  updateReadout(snr) { App.updatePlayback(snr); },
};
