// =====================================================================
// ui/popovers.js — everything that opens on top of the editor.
//
//   Overlay          shows one pop-up at a time; Esc or a click outside closes it
//   EffectPicker     choose a layer's effect (hover = live preview)
//   PalettePopover   palette presets + custom colours
//   ExportDialog     PNG / MP4 export with progress
//   ProjectMenu      new / open / save / example / rename + view options
//   ShortcutsPopover keyboard shortcuts
//   ContextMenu      right-click menu on a layer
// =====================================================================

const Overlay = {
  root: null,
  current: null,      // { el, anchor, onClose, modal }

  open(el, opts = {}) {
    this.close();
    this.root = this.root || document.getElementById('overlay-root');
    this.root.appendChild(el);
    this.current = { el, anchor: opts.anchor || null, onClose: opts.onClose, modal: !!opts.modal };
    if (opts.anchor) opts.anchor.classList.add('open');
    if (opts.place) opts.place(el);
    return el;
  },

  close(force) {
    const c = this.current;
    if (!c) return;
    if (c.locked && !force) return;              // e.g. while an MP4 is rendering
    this.current = null;
    if (c.anchor) c.anchor.classList.remove('open');
    c.el.remove();
    if (c.onClose) c.onClose();
  },

  isOpen() { return !!this.current; },

  // Opening the same pop-up again from its button closes it (toggle)
  toggle(anchor, openFn) {
    if (this.current && this.current.anchor === anchor) { this.close(); return; }
    openFn();
  },

  lock(on) { if (this.current) this.current.locked = on; },

  // --- positioning helpers ---
  clampY(el, y) { return Math.max(56, Math.min(y, window.innerHeight - el.offsetHeight - 12)); },
  leftOfPanel(el, anchor) {          // to the left of the right panel, aligned with the anchor
    const r = anchor.getBoundingClientRect();
    const panel = document.getElementById('right').getBoundingClientRect();
    el.style.left = (panel.left - 12 - el.offsetWidth) + 'px';
    el.style.top = this.clampY(el, r.top - 40) + 'px';
  },
  below(el, anchor, alignRight) {
    const r = anchor.getBoundingClientRect();
    el.style.top = (r.bottom + 6) + 'px';
    if (alignRight) el.style.left = Math.max(8, r.right - el.offsetWidth) + 'px';
    else el.style.left = Math.max(8, r.left) + 'px';
  },
};

// Close pop-ups when clicking somewhere else
window.addEventListener('pointerdown', (e) => {
  const c = Overlay.current;
  if (!c || c.modal) return;
  if (c.el.contains(e.target)) return;
  if (c.anchor && c.anchor.contains(e.target)) return;   // the button handles toggling itself
  Overlay.close();
}, true);

function popHeader(parent, title, key) {
  const h = Controls.el('div', 'pop-head');
  h.append(Controls.el('span', 't', title), Controls.el('span', 'k', key || 'Esc'));
  parent.appendChild(h);
  return h;
}

// ---------------------------------------------------------------------
const EffectPicker = {
  open(L, anchor) {
    const el = Controls.el('div', 'pop');
    el.style.width = '456px';
    popHeader(el, `Effect for “${L.name}”`, 'Esc to close');
    const grid = Controls.el('div', 'fx-grid');
    const original = L.mode;
    let applied = false;
    const preview = (mode) => { L.mode = mode; Layers.ensureParams(L); };
    for (const key of Object.keys(Effects.modes)) {
      const info = EFFECT_INFO[key] || { name: Effects.modes[key].label, desc: '' };
      const t = Controls.el('button', 'fx-tile' + (key === original ? ' current' : ''));
      const pic = Controls.el('div', 'pic');
      pic.innerHTML = Thumbs.svg(key, 196, 76);
      const nm = Controls.el('div', 'nm', info.name);
      if (key === original) nm.appendChild(Controls.el('span', 'chip', 'current'));
      t.append(pic, nm, Controls.el('div', 'ds', info.desc));
      t.addEventListener('mouseenter', () => { if (!applied) preview(key); });
      t.addEventListener('mouseleave', () => { if (!applied) preview(original); });
      t.addEventListener('click', () => {
        applied = true;
        preview(key);
        Overlay.close();
        App.refresh();
      });
      grid.appendChild(t);
    }
    el.appendChild(grid);
    Controls.helper(el, 'Hover to preview it on the poster, click to apply. Modifiers (ghosting, packet loss) stay on when you switch.');
    Overlay.open(el, {
      anchor,
      place: (p) => Overlay.leftOfPanel(p, anchor),
      onClose: () => { if (!applied) preview(original); },
    });
  },
};

// ---------------------------------------------------------------------
const PalettePopover = {
  open(anchor) {
    const el = Controls.el('div', 'pop');
    el.style.width = '320px';
    const build = () => {
      el.innerHTML = '';
      popHeader(el, 'Palette');
      Controls.helper(el, 'Used by every layer that has “Map to palette” switched on.').style.marginTop = '0';
      const list = Controls.el('div', 'group tight');
      list.style.gap = '2px';
      const cur = currentPaletteName();
      for (const [name, pal] of Object.entries(PALETTE_PRESETS)) {
        const b = Controls.el('button', 'preset' + (name === cur ? ' current' : ''));
        b.append(swatchesEl(pal, 22), Controls.el('span', 'nm', name));
        if (name === cur) b.appendChild(Controls.el('span', 'in-use', 'in use'));
        b.addEventListener('click', () => {
          Object.assign(State.palette, pal);
          App.paletteChanged(true);
          History.commitSoon();
          build();
          GlobalPanel.render();
        });
        list.appendChild(b);
      }
      el.appendChild(list);
      el.appendChild(Controls.el('div', 'divider'));
      const cu = Controls.section(el, 'Custom colours', { cls: 'tight', onAction: () => {
        Object.assign(State.palette, PALETTE_PRESETS['Crimson']);
        App.paletteChanged(true); History.commitSoon(); build(); GlobalPanel.render();
      } });
      const retintSoon = Controls.debounce(() => { App.paletteChanged(true); History.commitSoon(); GlobalPanel.render(); }, 150);
      const onColor = () => { Palette.rebuild(); retintSoon(); };
      Controls.color(cu, State.palette, 'shadow', 'Shadow', onColor);
      Controls.color(cu, State.palette, 'mid', 'Mid', onColor);
      Controls.color(cu, State.palette, 'high', 'High', onColor);
      Controls.color(cu, State.palette, 'peak', 'Peak', onColor);
    };
    build();
    Overlay.open(el, { anchor, place: (p) => Overlay.leftOfPanel(p, anchor) });
  },
};

function currentPaletteName() {
  const p = State.palette;
  const same = (a, b) => a.toLowerCase() === b.toLowerCase();
  for (const [name, q] of Object.entries(PALETTE_PRESETS)) {
    if (same(p.shadow, q.shadow) && same(p.mid, q.mid) && same(p.high, q.high) && same(p.peak, q.peak)) return name;
  }
  return 'Custom';
}

function swatchesEl(pal, size) {
  const s = Controls.el('span', 'swatches');
  for (const k of ['shadow', 'mid', 'high', 'peak']) {
    const c = Controls.el('span');
    c.style.background = pal[k];
    if (size) { c.style.width = size + 'px'; c.style.height = size + 'px'; }
    s.appendChild(c);
  }
  return s;
}

// ---------------------------------------------------------------------
const ExportDialog = {
  opts: { format: 'mp4', scale: 1, loops: 2 },
  el: null,

  open() {
    if (!State.layers.length) { App.toast('Import at least one image first.'); return; }
    const o = this.opts;
    const dim = Controls.el('div', 'dim');
    const d = Controls.el('div', 'dialog');
    dim.appendChild(d);
    dim.addEventListener('pointerdown', (e) => { if (e.target === dim) Overlay.close(); });
    popHeader(d, 'Export');
    const body = Controls.el('div', 'dialog-body');
    // Preview of the current frame
    const pv = Controls.el('canvas', 'dialog-preview');
    const pw = 168, ph = Math.round(pw * State.canvas.h / State.canvas.w);
    pv.width = pw * 2; pv.height = ph * 2;
    pv.style.height = ph + 'px';
    const src = (typeof pg !== 'undefined' && pg) ? pg.elt : null;   // preview buffer, without the selection box
    if (src) pv.getContext('2d').drawImage(src, 0, 0, pv.width, pv.height);
    const opt = Controls.el('div', 'dialog-opts');
    body.append(pv, opt);
    d.appendChild(body);

    const W = State.canvas.w, H = State.canvas.h, sec = State.signal.loopSeconds;
    Controls.segmented(opt, 'Format', [['Image · PNG', 'png'], ['Video · MP4', 'mp4']], o.format, (v) => { o.format = v; update(); });
    Controls.segmented(opt, 'Size', [[`${W} × ${H}`, 1], [`${W * 2} × ${H * 2}`, 2]], o.scale, (v) => { o.scale = v; update(); });
    const len = Controls.segmented(opt, 'Length', [1, 2, 3].map((n) => [`${n} loop${n > 1 ? 's' : ''} · ${+(n * sec).toFixed(1)} s`, n]), o.loops, (v) => { o.loops = v; update(); });
    const summary = Controls.el('div', 'summary');
    const hint = Controls.el('div', 'helper');
    hint.style.marginTop = '0';
    const prog = Controls.el('div', 'progress');
    prog.appendChild(Controls.el('div'));
    prog.style.display = 'none';
    opt.append(summary, hint, prog);

    const foot = Controls.el('div', 'dialog-foot');
    const note = Controls.el('span', 'note', 'Your images never leave this computer.');
    const cancel = Controls.button(null, 'Cancel', () => Overlay.close(), 'outline');
    const go = Controls.button(null, 'Export', () => this.start(), 'primary');
    foot.append(note, cancel, go);
    d.appendChild(foot);

    const update = () => {
      const w = W * o.scale, h = H * o.scale;
      len.style.display = o.format === 'mp4' ? '' : 'none';
      if (o.format === 'png') {
        summary.textContent = `PNG · ${w} × ${h} · the frame you see now`;
        hint.textContent = 'Pause and scrub the timeline first to pick the exact frame.';
        go.textContent = 'Save PNG';
      } else {
        const secs = sec * o.loops;
        const mb = Math.max(1, Math.round(Math.min(120e6, w * h * State.signal.fps * 0.9) * secs / 8 / 1e6 * 0.35));
        summary.textContent = `MP4 · H.264 · ${State.signal.fps} fps · ${secs} s · about ${mb} MB`;
        hint.textContent = 'Rendered in your browser — keep this tab open until it finishes.';
        go.textContent = 'Export MP4';
      }
    };
    update();
    this.el = { dim, go, cancel, note, prog, bar: prog.firstChild };
    Overlay.open(dim, { modal: true, onClose: () => { this.el = null; } });
  },

  start() {
    const o = this.opts;
    if (o.format === 'png') {
      Exporter.png(o.scale);
      Overlay.close();
      App.toast('PNG saved (check your Downloads folder).');
      return;
    }
    Exporter.mp4(o.scale, o.loops);
  },

  // Called by the exporter while rendering
  status(msg, busy, fraction) {
    const e = this.el;
    if (!e) { if (msg && !busy) App.toast(msg); return; }
    Overlay.lock(!!busy);
    e.go.disabled = !!busy;
    e.cancel.disabled = !!busy;
    e.note.textContent = msg;
    e.prog.style.display = '';
    if (fraction != null) e.bar.style.width = Math.round(fraction * 100) + '%';
    if (!busy && /^Saved/.test(msg)) {
      e.bar.style.width = '100%';
      e.note.textContent = msg + ' — check your Downloads folder.';
      e.go.textContent = 'Done';
      e.go.onclick = () => Overlay.close();
    }
  },
};

// ---------------------------------------------------------------------
const Menu = {
  // items: [{ label, key, action, danger, check, disabled }] or '—' or { group: 'Label' }
  build(items) {
    const m = Controls.el('div', 'menu');
    for (const it of items) {
      if (it === '—') { m.appendChild(Controls.el('div', 'sep')); continue; }
      if (it.group) { m.appendChild(Controls.el('div', 'group-label', it.group)); continue; }
      const b = Controls.el('button', 'item' + (it.danger ? ' danger' : ''));
      if (it.check !== undefined) b.appendChild(Controls.el('span', 'check', it.check ? '✓' : ''));
      b.appendChild(Controls.el('span', '', it.label));
      if (it.key) b.appendChild(Controls.el('span', 'k', it.key));
      b.disabled = !!it.disabled;
      b.addEventListener('click', () => { Overlay.close(); it.action(); });
      m.appendChild(b);
    }
    return m;
  },
};

const ProjectMenu = {
  open(anchor) {
    const m = Menu.build([
      { label: 'New project', action: () => App.newProject() },
      { label: 'Open project…', key: 'Ctrl O', action: () => document.getElementById('project-input').click() },
      { label: 'Save project', key: 'Ctrl S', action: () => IO.saveProject(), disabled: !State.layers.length },
      '—',
      { label: 'Open example: Divine Interference', action: () => IO.openExample() },
      { label: 'Rename project…', action: () => App.renameProject() },
      '—',
      { group: 'View' },
      { label: 'Fast preview (half resolution)', check: previewScale < 1, action: () => App.setPreviewScale(previewScale < 1 ? 1 : 0.5) },
      { label: 'Show selection box', check: App.showBox, action: () => { App.showBox = !App.showBox; } },
    ]);
    m.style.width = '280px';
    Overlay.open(m, { anchor, place: (el) => Overlay.below(el, anchor) });
  },
};

const ShortcutsPopover = {
  keys: [
    ['Play / pause', ['Space']], ['Step one frame (paused)', ['←', '→']], ['Undo', ['Ctrl', 'Z']], ['Redo', ['Ctrl', 'Shift', 'Z']],
    ['Duplicate layer', ['Ctrl', 'D']], ['Delete layer', ['Del']], ['Hide / show layer', ['H']],
    ['Save project', ['Ctrl', 'S']], ['Open project', ['Ctrl', 'O']], ['Export', ['E']], ['Close pop-up', ['Esc']],
  ],
  open(anchor) {
    const el = Controls.el('div', 'pop');
    el.style.width = '300px';
    popHeader(el, 'Keyboard shortcuts');
    const list = Controls.el('div', 'keys');
    for (const [label, ks] of this.keys) {
      const r = Controls.el('div', 'key-row');
      r.appendChild(Controls.el('span', 'label', label));
      for (const k of ks) r.appendChild(Controls.el('kbd', '', k));
      list.appendChild(r);
    }
    el.appendChild(list);
    const row = Controls.el('div');
    Controls.button(row, 'Open the full guide', () => { Overlay.close(); Help.open(); }, 'link');
    el.appendChild(row);
    Overlay.open(el, { anchor, place: (p) => Overlay.below(p, anchor, true) });
  },
};

const ContextMenu = {
  open(x, y, items) {
    const m = Menu.build(items);
    Overlay.open(m, {
      place: (el) => {
        el.style.left = Math.min(x, window.innerWidth - el.offsetWidth - 8) + 'px';
        el.style.top = Math.min(y, window.innerHeight - el.offsetHeight - 8) + 'px';
      },
    });
  },
};
