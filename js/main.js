// =====================================================================
// main.js — starts the app (p5.js setup / draw) and handles input:
// top bar, playback bar, drag & drop, the canvas, keyboard shortcuts.
//
// Keyboard:
//   Space  pause / play          ← / →  step one frame (while paused)
//   Ctrl+Z undo                  Ctrl+Shift+Z / Ctrl+Y  redo
//   Ctrl+S save project          Ctrl+O open project
//   Ctrl+D duplicate layer       Del    delete layer      H  hide / show layer
//   E      export                ?      shortcuts         Esc  close pop-up
// =====================================================================

let pg;                 // preview buffer
let previewScale = 1;   // 1 = full, 0.5 = half resolution preview (faster on slow laptops)

const App = {
  scope: 'poster',      // which tab the inspector shows: 'layer' or 'poster'
  scopeAuto: true,      // true = the app chose the tab (empty project), not the user
  projectName: 'untitled',
  showBox: true,

  // Rebuild the panels after a structural change (layers added, effect changed…)
  refresh() {
    History.commitSoon();
    const empty = !State.layers.length;
    if (empty) { this.scope = 'poster'; this.scopeAuto = true; }
    else if (this.scopeAuto && selectedLayer()) { this.scope = 'layer'; this.scopeAuto = false; }
    LayersPanel.render();
    Inspector.render();
    for (const id of ['playback', 'plate-caption', 'zoom-label']) document.getElementById(id).classList.toggle('hidden', empty);
    document.getElementById('dropzone').classList.toggle('hidden', !empty);
    document.body.classList.toggle('empty', empty);
    this.layoutStage();
  },

  select(L) {
    State.selectedId = L ? L.id : null;
    if (L) { this.scope = 'layer'; this.scopeAuto = false; }
    this.refresh();
  },

  setScope(s) {
    this.scope = s;
    this.scopeAuto = false;
    Overlay.close();
    Inspector.render();
  },

  deleteLayer(L) {
    if (!L) return;
    Layers.remove(L);
    this.refresh();
    App.toast(`Deleted “${L.name}”. Ctrl+Z brings it back.`);
  },

  setProjectName(name) {
    this.projectName = (name || 'untitled').trim() || 'untitled';
    document.getElementById('project-name').textContent = this.projectName;
    document.title = this.projectName + ' — relic';
  },

  renameProject() {
    const n = prompt('Project name', this.projectName);
    if (n !== null) this.setProjectName(n.replace(/[\\/:*?"<>|]/g, '').slice(0, 60));
  },

  newProject() {
    if (History.dirty && State.layers.length && !confirm('Start a new project? Unsaved changes will be lost.')) return;
    State.layers = [];
    State.selectedId = null;
    Object.assign(State.palette, PALETTE_PRESETS['Crimson']);
    Object.assign(State.background, { mode: 'palette', color: '#000000' });
    Object.assign(State.signal, { loopSeconds: 8, snrMin: 3, snrMax: 24 });
    State.overlays = {};
    ensureOverlays();
    Palette.rebuild();
    State.frame = 0;
    this.setCanvasSize(1080, 1350, true);
    this.setProjectName('untitled');
    this.updateBackgroundView();
    this.refresh();
    History.reset();
  },

  // Show a checkerboard behind the canvas when the background is transparent
  updateBackgroundView() {
    const cnv = document.querySelector('#stage canvas.p5Canvas');
    if (cnv) cnv.classList.toggle('transparent', State.background.mode === 'transparent');
  },

  setCanvasSize(w, h, silent) {
    State.canvas.w = w;
    State.canvas.h = h;
    resizeCanvas(w, h);
    App.makePreviewBuffer();
    App.layoutStage();
    if (!silent) { GlobalPanel.render(); App.refresh(); }
  },

  setPreviewScale(v) {
    previewScale = v;
    App.makePreviewBuffer();
  },

  makePreviewBuffer() {
    pg = createGraphics(Math.round(State.canvas.w * previewScale), Math.round(State.canvas.h * previewScale));
    pg.pixelDensity(1);
  },

  // Palette changed: rebuild the color ramp, re-tint layers if needed
  paletteChanged(retint) {
    Palette.rebuild();
    if (retint) Layers.retintAll();
  },

  // Scale the canvas (CSS only) to fit the middle area, leaving room for the
  // caption above and the playback bar below; place the caption and drop zone.
  layoutStage() {
    const stage = document.getElementById('stage');
    const cnv = document.querySelector('#stage canvas.p5Canvas');
    if (!cnv) return;
    const W = State.canvas.w, H = State.canvas.h;
    const s = Math.min((stage.clientWidth - 80) / W, (stage.clientHeight - 170) / H);
    const w = Math.floor(W * s), h = Math.floor(H * s);
    cnv.style.width = w + 'px';
    cnv.style.height = h + 'px';
    const left = (stage.clientWidth - w) / 2;
    const top = Math.max(50, (stage.clientHeight - h) / 2 - 20);
    cnv.style.position = 'absolute';
    cnv.style.left = left + 'px';
    cnv.style.top = top + 'px';
    const cap = document.getElementById('plate-caption');
    cap.style.left = left + 'px';
    cap.style.top = (top - 30) + 'px';
    document.getElementById('plate-size').textContent = `${W} × ${H}`;
    const dz = document.getElementById('dropzone');
    Object.assign(dz.style, { left: left + 'px', top: top + 'px', width: w + 'px', height: h + 'px' });
    document.getElementById('zoom-label').textContent = `Fit · ${Math.round(s * 100)}%`;
  },

  toast(msg) {
    const t = document.getElementById('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(this._toast);
    this._toast = setTimeout(() => t.classList.remove('show'), 2600);
  },

  togglePlay() {
    State.playing = !State.playing;
    document.getElementById('btn-play').classList.toggle('paused', !State.playing);
  },

  // Playback bar: time, SNR and the signal curve with a playhead
  updatePlayback(snr) {
    if (frameCount % 3 !== 0 && State.playing) return;
    const n = loopFrames(), f = State.frame % n, fps = State.signal.fps;
    document.getElementById('pb-time').textContent = `${(f / fps).toFixed(1)} / ${(n / fps).toFixed(1)} s`;
    document.getElementById('pb-snr').textContent = `SNR ${snr.toFixed(0)} dB`;
    const c = document.getElementById('pb-curve'), g = c.getContext('2d');
    const w = c.width, h = c.height;
    g.clearRect(0, 0, w, h);
    g.strokeStyle = '#55524b';
    g.lineWidth = 2;
    g.beginPath();
    for (let i = 0; i <= 80; i++) {
      const t = i / 80, v = 0.5 - 0.5 * Math.cos(Math.PI * 2 * t);
      const x = t * w, y = h - 4 - v * (h - 8);
      i ? g.lineTo(x, y) : g.moveTo(x, y);
    }
    g.stroke();
    g.fillStyle = '#ff4a32';
    g.fillRect(Math.round(f / n * w) - 1.5, 0, 3, h);
    if (frameCount % 30 === 0) this.updateSaveState();
  },

  updateSaveState() {
    const el = document.getElementById('save-state');
    const unsaved = History.dirty && State.layers.length > 0;
    el.textContent = unsaved ? 'unsaved changes' : (State.layers.length ? 'saved' : '');
    el.classList.toggle('unsaved', unsaved);
  },
};

// ---------------------------------------------------------------------
function setup() {
  pixelDensity(1);
  createCanvas(State.canvas.w, State.canvas.h).parent('stage');
  frameRate(State.signal.fps);
  noiseDetail(2, 0.5);
  noiseSeed(3);
  App.makePreviewBuffer();

  Palette.rebuild();
  ensureOverlays();
  App.refresh();
  bindInput();
  App.layoutStage();
  History.reset();
  smallScreenNotice();
  // /app/?example opens the example project (used by the Gallery's "Open it in relic")
  if (new URLSearchParams(location.search).has('example')) IO.openExample();
}

function draw() {
  VideoLayers.tick();                            // copy the current video frames into their layers
  const snr = Renderer.render(pg, State.frame);
  clear();                                       // needed so a transparent background stays transparent
  image(pg, 0, 0, State.canvas.w, State.canvas.h);
  drawSelection();
  GlobalPanel.updateReadout(snr);
  if (State.playing) State.frame = (State.frame + 1) % loopFrames();
}

function windowResized() {
  App.layoutStage();
}

// Red box with corner handles around the selected layer (preview only, never exported)
function drawSelection() {
  const L = selectedLayer();
  if (!L || !L.visible || !App.showBox || App.scope !== 'layer') return;
  const b = Layers.bounds(L);
  const ctx = drawingContext;
  const k = State.canvas.w / (parseFloat(document.querySelector('#stage canvas.p5Canvas').style.width) || State.canvas.w);
  ctx.save();
  ctx.strokeStyle = '#ff4a32';
  ctx.lineWidth = 1.5 * k;
  ctx.strokeRect(b.x, b.y, b.w, b.h);
  const hs = 8 * k;
  ctx.fillStyle = '#efe9dc';
  for (const [x, y] of [[b.x, b.y], [b.x + b.w, b.y], [b.x, b.y + b.h], [b.x + b.w, b.y + b.h]]) {
    ctx.fillRect(x - hs / 2, y - hs / 2, hs, hs);
    ctx.strokeRect(x - hs / 2, y - hs / 2, hs, hs);
  }
  ctx.restore();
}

// ---------------------------------------------------------------------
function bindInput() {
  const $ = (id) => document.getElementById(id);
  const fileInput = $('file-input');
  const projInput = $('project-input');

  // --- Top bar ---
  $('btn-import').onclick = () => fileInput.click();
  $('btn-text').onclick = async () => {
    const L = await Texts.create();
    Layers.add(L);
    App.setScope('layer');
    App.refresh();
    History.commit();
  };
  $('dz-import').onclick = () => fileInput.click();
  $('dz-example').onclick = () => IO.openExample();
  $('btn-undo').onclick = () => History.undo();
  $('btn-redo').onclick = () => History.redo();
  $('btn-export').onclick = () => ExportDialog.open();
  $('btn-project').onclick = (e) => Overlay.toggle(e.currentTarget, () => ProjectMenu.open($('btn-project')));
  $('btn-help').onclick = (e) => Overlay.toggle(e.currentTarget, () => ShortcutsPopover.open($('btn-help')));
  $('tab-layer').onclick = () => App.setScope('layer');
  $('tab-poster').onclick = () => App.setScope('poster');
  fileInput.onchange = () => { IO.importFiles(fileInput.files); fileInput.value = ''; };
  projInput.onchange = () => { if (projInput.files[0]) IO.openProjectFile(projInput.files[0]); projInput.value = ''; };

  // --- Playback bar ---
  $('btn-play').onclick = () => App.togglePlay();
  $('pb-curve').addEventListener('pointerdown', (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    State.frame = Math.min(loopFrames() - 1, Math.max(0, Math.round((e.clientX - r.left) / r.width * loopFrames())));
    if (State.playing) App.togglePlay();
    GlobalPanel.updateReadout(Signal.snrAt(State.frame / loopFrames()));
  });

  // Any finished change in the side panels or pop-ups → remember it for undo
  for (const id of ['left', 'right', 'overlay-root']) $(id).addEventListener('change', () => History.commitSoon());

  // --- Keyboard ---
  window.addEventListener('keydown', (e) => {
    const el = document.activeElement;
    const typing = el && (el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' ||
                          (el.tagName === 'INPUT' && !['range', 'checkbox', 'color'].includes(el.type)));
    const k = e.key.toLowerCase();
    const mod = e.ctrlKey || e.metaKey;
    if (e.key === 'Escape') {
      if (Help.isOpen()) Help.close(); else Overlay.close();
      return;
    }
    if (typing) return;
    if (mod && k === 'z' && !e.shiftKey) { e.preventDefault(); History.undo(); return; }
    if (mod && (k === 'y' || (k === 'z' && e.shiftKey))) { e.preventDefault(); History.redo(); return; }
    if (mod && k === 's') { e.preventDefault(); if (State.layers.length) IO.saveProject(); return; }
    if (mod && k === 'o') { e.preventDefault(); projInput.click(); return; }
    if (Exporter.busy || Help.isOpen()) return;
    const L = selectedLayer();
    if (mod && k === 'd') { e.preventDefault(); if (L) { Layers.duplicate(L); App.refresh(); } return; }
    if (mod) return;
    if (e.key === ' ') { e.preventDefault(); App.togglePlay(); return; }
    if (!State.playing && e.key === 'ArrowRight') { State.frame = (State.frame + 1) % loopFrames(); return; }
    if (!State.playing && e.key === 'ArrowLeft') { State.frame = (State.frame - 1 + loopFrames()) % loopFrames(); return; }
    if ((e.key === 'Delete' || e.key === 'Backspace') && L) { e.preventDefault(); App.deleteLayer(L); return; }
    if (k === 'h' && L) { L.visible = !L.visible; App.refresh(); return; }
    if (k === 'e') { Overlay.close(); ExportDialog.open(); return; }
    if (e.key === '?') { Overlay.toggle($('btn-help'), () => ShortcutsPopover.open($('btn-help'))); }
  });

  // Warn before closing the tab with unsaved work
  window.addEventListener('beforeunload', (e) => {
    if (History.dirty && State.layers.length) { e.preventDefault(); e.returnValue = ''; }
  });

  // --- Drag & drop files anywhere on the page (layer reordering is handled by the list) ---
  const isFiles = (e) => e.dataTransfer && [...e.dataTransfer.types].includes('Files');
  window.addEventListener('dragover', (e) => { if (!isFiles(e)) return; e.preventDefault(); document.body.classList.add('dragging'); });
  window.addEventListener('dragleave', (e) => { if (!e.relatedTarget) document.body.classList.remove('dragging'); });
  window.addEventListener('drop', (e) => {
    document.body.classList.remove('dragging');
    if (!isFiles(e)) return;
    e.preventDefault();
    const files = [...e.dataTransfer.files];
    const proj = files.find((f) => f.name.endsWith('.json'));
    if (proj) IO.openProjectFile(proj);
    else IO.importFiles(files);
  });

  // --- Click / drag layers on the canvas ---
  const cnv = document.querySelector('#stage canvas.p5Canvas');
  let drag = null;
  const toCanvas = (e) => {
    const r = cnv.getBoundingClientRect();
    return [(e.clientX - r.left) / r.width * State.canvas.w, (e.clientY - r.top) / r.height * State.canvas.h];
  };
  const hitAt = (px, py) => [...State.layers].reverse().find((L) => L.visible && Layers.hit(L, px, py));
  cnv.addEventListener('pointerdown', (e) => {
    const [px, py] = toCanvas(e);
    const hit = hitAt(px, py);                 // topmost visible layer under the cursor
    if (!hit) {                                // empty area → poster settings
      if (State.selectedId !== null || App.scope !== 'poster') { State.selectedId = null; App.scope = 'poster'; App.scopeAuto = false; App.refresh(); }
      return;
    }
    if (hit.id !== State.selectedId || App.scope !== 'layer') App.select(hit);
    drag = { L: hit, dx: px - hit.x, dy: py - hit.y };
    cnv.setPointerCapture(e.pointerId);
  });
  cnv.addEventListener('pointermove', (e) => {
    const [px, py] = toCanvas(e);
    if (!drag) { cnv.classList.toggle('can-move', !!hitAt(px, py)); return; }
    drag.L.x = Math.round(px - drag.dx);
    drag.L.y = Math.round(py - drag.dy);
    Inspector.syncPosition();
  });
  const end = () => { if (drag) History.commitSoon(); drag = null; };
  cnv.addEventListener('pointerup', end);
  cnv.addEventListener('pointercancel', end);
}
