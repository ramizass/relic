// =====================================================================
// export.js — PNG and MP4 export.
//
// MP4: every frame is rendered one by one (not recorded in real time), so
// the video is always smooth at the project fps, even if the preview stutters.
// Frames are encoded to H.264 with the browser's WebCodecs API (Chrome / Edge)
// and packed into an .mp4 file with mp4-muxer (libs/).
// =====================================================================

const Exporter = {
  busy: false,
  buffers: {},      // off-screen canvases, reused: { 'WxH': p5.Graphics }

  buffer(w, h) {
    const key = `${w}x${h}`;
    if (!this.buffers[key]) {
      const g = createGraphics(w, h);
      g.pixelDensity(1);
      this.buffers[key] = g;
    }
    return this.buffers[key];
  },

  png(scale) {
    if (this.busy) return;
    const g = this.buffer(State.canvas.w * scale, State.canvas.h * scale);
    Renderer.render(g, State.frame);
    saveCanvas(g, `relic_${g.width}x${g.height}_f${nf(State.frame % loopFrames(), 3)}`, 'png');
  },

  async mp4(scale, loops) {
    if (this.busy) return;
    if (!State.layers.length) { App.toast('Import at least one image first.'); return; }
    if (!('VideoEncoder' in window)) {
      alert('MP4 export needs a browser with WebCodecs. Please use Chrome or Edge.');
      return;
    }
    const W = State.canvas.w * scale, H = State.canvas.h * scale;
    const fps = State.signal.fps;
    const perLoop = loopFrames();
    const total = perLoop * loops;
    const bitrate = Math.min(120e6, Math.round(W * H * fps * 0.9));   // ≈ 40 Mbps at 1080 × 1350

    const config = await this.pickConfig(W, H, fps, bitrate);
    if (!config) {
      alert(`This browser can't encode H.264 at ${W} × ${H}. Try the 1× resolution.`);
      return;
    }

    this.busy = true;
    noLoop();                                         // freeze the live preview
    const startFrame = State.frame;
    VideoLayers.pauseAll();                           // videos are moved frame by frame below
    const muxer = new Mp4Muxer.Muxer({
      target: new Mp4Muxer.ArrayBufferTarget(),
      video: { codec: 'avc', width: W, height: H, frameRate: fps },
      fastStart: 'in-memory',
    });
    let failed = null;
    const encoder = new VideoEncoder({
      output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
      error: (e) => { failed = e; },
    });
    encoder.configure(config);
    const g = this.buffer(W, H);

    try {
      for (let i = 0; i < total; i++) {
        if (failed) throw failed;
        await VideoLayers.seekAll(i % perLoop);
        Renderer.render(g, i % perLoop, { opaque: true });
        const frame = new VideoFrame(g.elt, {
          timestamp: Math.round((i * 1e6) / fps),
          duration: Math.round(1e6 / fps),
        });
        encoder.encode(frame, { keyFrame: i % fps === 0 });
        frame.close();
        while (encoder.encodeQueueSize > 4) await sleep(5);
        if (i % 5 === 0) {
          GlobalPanel.setStatus(`Rendering ${i + 1} / ${total} frames…`, true, (i + 1) / total);
          await sleep(0);
        }
      }
      await encoder.flush();
      if (failed) throw failed;
      muxer.finalize();
      const name = `relic_${W}x${H}_${+(State.signal.loopSeconds * loops).toFixed(1)}s.mp4`;
      downloadBlob(new Blob([muxer.target.buffer], { type: 'video/mp4' }), name);
      GlobalPanel.setStatus(`Saved ${name}`, false);
    } catch (e) {
      console.error(e);
      alert('Recording failed: ' + e.message);
      GlobalPanel.setStatus('Recording failed.', false);
    } finally {
      if (encoder.state !== 'closed') encoder.close();
      State.frame = startFrame;
      this.busy = false;
      loop();
    }
  },

  // Try several H.264 profiles; use the first one the browser accepts
  async pickConfig(width, height, framerate, bitrate) {
    const codecs = ['avc1.640033', 'avc1.640034', 'avc1.4d0033', 'avc1.42003e'];
    for (const codec of codecs) {
      for (const hardwareAcceleration of ['no-preference', 'prefer-software']) {
        const cfg = { codec, width, height, framerate, bitrate, hardwareAcceleration,
                      bitrateMode: 'variable', avc: { format: 'avc' } };
        try {
          const res = await VideoEncoder.isConfigSupported(cfg);
          if (res.supported) return res.config;
        } catch (e) { /* try the next one */ }
      }
    }
    return null;
  },
};

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}
