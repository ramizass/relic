// =====================================================================
// io.js — importing images, saving and opening projects.
//
// A project file (.relic.json) contains every setting AND the images
// themselves (embedded as text), so one file is enough to reopen a work
// on any computer.
// =====================================================================

const IO = {
  // Read a File as a data URL (the image encoded as text)
  readAsDataURL(file) {
    return new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(r.result);
      r.onerror = reject;
      r.readAsDataURL(file);
    });
  },

  loadImageAsync(url) {
    return new Promise((resolve, reject) => loadImage(url, resolve, reject));
  },

  async importFiles(fileList) {
    const all = [...fileList];
    const images = all.filter((f) => /image\/(png|jpeg|webp)/.test(f.type));
    const videos = all.filter((f) => VideoLayers.isVideoFile(f));
    const total = images.length + videos.length;
    if (!total) { App.toast('Only PNG, JPG or WebP images and MP4 or WebM videos can be imported.'); return; }
    App.toast(`Importing ${total} file(s)…`);
    for (const f of images) {
      const url = await this.readAsDataURL(f);
      const img = await this.loadImageAsync(url);
      Layers.add(Layers.create(img, f.name.replace(/\.[^.]+$/, ''), url));
    }
    let done = images.length, relinked = 0;
    for (const f of videos) {
      try {
        // A video with the same file name as a disconnected layer reconnects it
        const missing = State.layers.find((L) => L.missingVideo === f.name);
        if (missing) { await VideoLayers.relink(missing, f); relinked++; }
        else Layers.add(await VideoLayers.create(f));
        done++;
      } catch (e) {
        console.error(e);
        App.toast(`Could not open ${f.name}: ${e.message}.`);
      }
    }
    if (videos.length) { VideoLayers.followLoop(); State.frame = 0; }
    App.refresh();
    if (done) App.toast(relinked ? `Reconnected ${relinked} video(s).` : `Imported ${done} file(s).`);
  },

  // The example project shipped in projects/ (needs Live Server or a web host)
  async openExample() {
    if (State.layers.length && !confirm('Open the example project? Unsaved changes will be lost.')) return;
    try {
      let res = await fetch('/projects/divine-interference.relic.json');
      if (!res.ok) res = await fetch('/projects/divine-interference.releak.json');   // older file name
      if (!res.ok) throw new Error(res.status);
      await this.loadProject(await res.json());
      App.setProjectName('divine-interference');
    } catch (e) {
      App.toast('Could not load the example. Open the app with Live Server, not by double-clicking.');
    }
  },

  // --- Save -----------------------------------------------------------
  saveProject() {
    const data = {
      app: 'relic',
      version: State.version,
      canvas: State.canvas,
      background: State.background,
      palette: State.palette,
      signal: State.signal,
      overlays: State.overlays,
      layers: State.layers.map((L) => ({
        name: L.name, image: L.dataURL, visible: L.visible,
        x: L.x, y: L.y, scale: L.scale, opacity: L.opacity, brightness: L.brightness,
        usePalette: L.usePalette, invert: L.invert, keyBlack: L.keyBlack, blend: L.blend,
        mode: L.mode, params: L.params, modifiers: L.modifiers,
        // video layers: the file itself is not saved, only its name (image = a still frame)
        video: (L.videoName || L.missingVideo) ? { name: L.videoName || L.missingVideo } : undefined,
        text: L.text || undefined,          // text layers: editable again after opening
      })),
    };
    const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
    downloadBlob(blob, (App.projectName || 'project') + '.relic.json');
    History.dirty = false;
    App.toast('Project saved (check your Downloads folder).');
  },

  // --- Open -----------------------------------------------------------
  async openProjectFile(file) {
    try {
      const data = JSON.parse(await file.text());
      await this.loadProject(data);
      App.setProjectName(file.name.replace(/(\.relic|\.releak)?\.json$/i, ''));
    } catch (e) {
      console.error(e);
      App.toast('Could not open this file: ' + e.message);
    }
  },

  async loadProject(data) {
    // projects from earlier versions (releak, afterglow, tech-des) still open
    if (!['relic', 'releak', 'afterglow', 'tech-des'].includes(data.app)) throw new Error('not a relic project');
    App.toast('Opening project…');
    State.layers = [];
    State.selectedId = null;
    Object.assign(State.palette, data.palette);
    Object.assign(State.background, { mode: 'palette', color: '#000000' }, data.background || {});
    Object.assign(State.signal, data.signal);
    State.overlays = data.overlays || {};
    ensureOverlays();
    Palette.rebuild();
    App.setCanvasSize(data.canvas.w, data.canvas.h, true);
    for (const d of data.layers) {
      const img = await this.loadImageAsync(d.image);
      const L = Layers.create(img, d.name, d.image);
      Object.assign(L, {
        visible: d.visible, x: d.x, y: d.y, scale: d.scale, opacity: d.opacity,
        brightness: d.brightness, usePalette: d.usePalette,
        invert: !!d.invert, keyBlack: !!d.keyBlack, blend: d.blend || 'source-over',
        mode: Effects.modes[d.mode] ? d.mode : 'plain',
        params: d.params || {}, modifiers: d.modifiers || {},
      });
      if (d.video) L.missingVideo = d.video.name;   // reconnected when the video is imported again
      if (d.text) L.text = d.text;
      Layers.ensureParams(L);
      Layers.retint(L);
      Layers.add(L);
    }
    State.frame = 0;
    App.updateBackgroundView();
    GlobalPanel.render();
    App.refresh();
    History.reset();
    const missing = State.layers.filter((L) => L.missingVideo).map((L) => L.missingVideo);
    App.toast(missing.length ? `Project opened. Import ${[...new Set(missing)].join(', ')} again to reconnect the video.` : 'Project opened.');
  },
};

function downloadBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
