// =====================================================================
// video.js — video layers (picture only, no sound).
//
// A video layer works like an image layer: every frame, the current video
// frame is copied into the layer's pixels (L.src), and the effects read
// those pixels as usual.
//
// Timing:
//   • The loop length follows the longest video, so the export loops
//     without a seam. Shorter videos repeat inside the loop.
//   • Preview: the longest video plays and the loop clock follows it,
//     so picture and effects stay in sync even if the preview is slow.
//   • Export: before each frame, every video is moved (seeked) to the
//     exact time of that frame, so the MP4 is frame-accurate.
//
// Videos are not stored in the project file (too large). The file keeps a
// still frame; import the same video again to reconnect it.
// =====================================================================

const VideoLayers = {
  all: new Set(),     // every <video> element created this session

  isVideoFile(f) {
    return /^video\//.test(f.type) || /\.(mp4|m4v|webm|mov)$/i.test(f.name);
  },

  // Load a video file into a hidden, muted <video> element
  async open(file) {
    const v = document.createElement('video');
    v.muted = true;
    v.defaultMuted = true;
    v.playsInline = true;
    v.loop = true;
    v.preload = 'auto';
    const url = URL.createObjectURL(file);
    await new Promise((resolve, reject) => {
      v.onloadeddata = resolve;
      v.onerror = () => reject(new Error('this browser cannot play this video format'));
      v.src = url;
    });
    if (!isFinite(v.duration) || v.duration <= 0) throw new Error('the video length is unknown');
    this.all.add(v);
    return v;
  },

  // Working size: no larger than the canvas, so copying pixels stays fast
  workSize(v) {
    const cap = Math.max(State.canvas.w, State.canvas.h);
    const s = Math.min(1, cap / Math.max(v.videoWidth, v.videoHeight));
    return [Math.max(1, Math.round(v.videoWidth * s)), Math.max(1, Math.round(v.videoHeight * s))];
  },

  // New layer from a video file
  async create(file) {
    const v = await this.open(file);
    await this.seek(v, this.frameTime(v, 0));
    const [w, h] = this.workSize(v);
    const img = createImage(w, h);
    img.canvas.getContext('2d').drawImage(v, 0, 0, w, h);
    const still = img.canvas.toDataURL('image/jpeg', 0.85);   // thumbnail + saved in the project
    const L = Layers.create(img, file.name.replace(/\.[^.]+$/, ''), still);
    this.attach(L, v, file.name);
    return L;
  },

  attach(L, v, fileName) {
    L.video = v;
    L.videoName = fileName;
    L.videoTime = -1;          // time of the frame currently in L.src
    delete L.missingVideo;
  },

  // Reconnect a layer from a saved project to its video file
  async relink(L, file) {
    const v = await this.open(file);
    this.attach(L, v, file.name);
    await this.seek(v, this.frameTime(v, State.frame));
    this.grab(L);
  },

  // Same video on a copied layer (own pixel buffer, shared <video>)
  duplicateSource(L) {
    return createImage(L.src.width, L.src.height);
  },

  // Copy the video's current frame into the layer's pixels
  grab(L) {
    const img = L.src, ctx = img.canvas.getContext('2d');
    ctx.clearRect(0, 0, img.width, img.height);
    ctx.drawImage(L.video, 0, 0, img.width, img.height);
    img.loadPixels();
    L.srcOrig = img.pixels;
    L.srcInv = null;           // rebuilt by retint when Invert is on
    Layers.retint(L);
    L.videoTime = L.video.currentTime;
  },

  // The video that sets the loop length: the longest one
  master() {
    let m = null;
    for (const L of State.layers) {
      if (L.video && (!m || L.video.duration > m.video.duration)) m = L;
    }
    return m;
  },

  // Loop length = master video length, rounded to whole frames
  followLoop() {
    const m = this.master();
    if (!m) return;
    const fps = State.signal.fps;
    const sec = Math.max(1, Math.round(m.video.duration * fps)) / fps;
    if (Math.abs(State.signal.loopSeconds - sec) > 1e-6) {
      State.signal.loopSeconds = sec;
      State.frame %= loopFrames();
    }
  },

  // Video time for a loop frame: the middle of that frame, wrapped for shorter videos
  frameTime(v, frame) {
    const t = (frame + 0.5) / State.signal.fps;
    return Math.min(v.duration - 1e-3, t % v.duration);
  },

  // Called once per preview frame, before rendering
  tick() {
    if (!this.all.size) return;
    this.followLoop();
    const fps = State.signal.fps;
    const m = this.master();
    // While playing, the loop clock follows the master video
    if (State.playing && m && !m.video.paused && m.video.readyState >= 2) {
      State.frame = Math.min(loopFrames() - 1, Math.floor(m.video.currentTime * fps));
    }
    const used = new Set();
    for (const L of State.layers) {
      if (!L.video || !L.visible) continue;
      const v = L.video;
      used.add(v);
      const want = this.frameTime(v, State.frame);
      if (State.playing) {
        if (v.paused) v.play().catch(() => {});
        if (L !== m) {                              // keep other videos close to the clock
          let d = Math.abs(v.currentTime - want);
          d = Math.min(d, v.duration - d);
          if (d > 0.3 && !v.seeking) v.currentTime = want;
        }
      } else {
        if (!v.paused) v.pause();
        if (!v.seeking && Math.abs(v.currentTime - want) > 0.5 / fps) v.currentTime = want;   // scrubbing
      }
      if (v.readyState >= 2 && !v.seeking && v.currentTime !== L.videoTime) this.grab(L);
    }
    for (const v of this.all) if (!used.has(v) && !v.paused) v.pause();
  },

  pauseAll() {
    for (const v of this.all) v.pause();
  },

  // Move a video to time t and wait until that frame is ready
  seek(v, t) {
    return new Promise((resolve) => {
      if (v.readyState >= 2 && !v.seeking && Math.abs(v.currentTime - t) < 1e-4) { resolve(); return; }
      const done = () => { v.removeEventListener('seeked', done); clearTimeout(timer); resolve(); };
      const timer = setTimeout(done, 3000);       // never hang an export on a broken file
      v.addEventListener('seeked', done);
      v.currentTime = t;
    });
  },

  // Export: put every visible video on the exact frame, then copy the pixels
  async seekAll(frame) {
    const byVideo = new Map();
    for (const L of State.layers) {
      if (!L.video || !L.visible) continue;
      if (!byVideo.has(L.video)) byVideo.set(L.video, this.seek(L.video, this.frameTime(L.video, frame)));
    }
    await Promise.all(byVideo.values());
    for (const L of State.layers) if (L.video && L.visible) this.grab(L);
  },
};
