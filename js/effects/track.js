// =====================================================================
// effects/track.js — render mode "Target track".
//
// A track-while-scan radar follows many targets at once: each one gets a
// box, a center mark and a track number. Here the "targets" are bright
// areas of the layer. This is brightness detection, not object recognition.
//
// How it works:
//   1. The layer is read as a brightness grid (sampleGrid) at up to three
//      cell sizes, coarse → fine.
//   2. Neighbouring bright cells are joined into blobs (flood fill).
//      Finer levels use a higher threshold, so small boxes sit on the
//      highlights inside the big ones.
//   3. Every blob becomes a box with a center dot and a label.
//
// The shared SNR moves it: when the signal is weak, boxes jitter, some
// tracks drop out and false tracks flicker in. When it is strong, every
// box locks onto its target. On a video layer the boxes follow the video.
// =====================================================================

Effects.registerMode('track', {
  label: 'Target track',
  params: {
    image:       { label: 'Image', type: 'range', min: 0, max: 1, step: 0.05, default: 0.85 },
    threshold:   { label: 'Threshold', type: 'range', min: 0.05, max: 0.95, step: 0.01, default: 0.45 },
    cell:        { label: 'Detail (px)', type: 'range', min: 6, max: 40, step: 1, default: 14 },
    levels:      { label: 'Levels', type: 'range', min: 1, max: 3, step: 1, default: 3 },
    minSize:     { label: 'Min size (px)', type: 'range', min: 0, max: 120, step: 2, default: 10 },
    maxTracks:   { label: 'Max tracks', type: 'range', min: 5, max: 200, step: 5, default: 70 },

    lineWidth:   { label: 'Line width', type: 'range', min: 0.5, max: 4, step: 0.25, default: 1 },
    centerDot:   { label: 'Center dot', type: 'check', default: true },
    labels:      { label: 'Labels', type: 'select', options: { 'Off': 'off', 'Track ID': 'id', 'Coordinates': 'xy', 'Value': 'value' }, default: 'id' },
    labelSize:   { label: 'Label size', type: 'range', min: 5, max: 18, step: 0.5, default: 7 },

    falseTracks: { label: 'False tracks', type: 'range', min: 0, max: 1, step: 0.05, default: 0.35 },
    jitter:      { label: 'Jitter', type: 'range', min: 0, max: 1, step: 0.05, default: 0.4 },
    updates:     { label: 'Updates / loop', type: 'range', min: 4, max: 60, step: 1, default: 24 },
  },

  // Blobs for one level, cached until the pixels or settings change
  blobs(L, lv, cols, rows, thr) {
    const g = sampleGrid(L, 'track' + lv, cols, rows);
    const key = `${g.key}|${thr}`;
    const c = L.cache['trackBlobs' + lv];
    if (c && c.key === key) return c.list;

    const n = cols * rows, on = new Uint8Array(n), seen = new Uint8Array(n);
    for (let i = 0; i < n; i++) on[i] = cellLevel(g, i, true) >= thr ? 1 : 0;
    const list = [], stack = [];
    for (let s = 0; s < n; s++) {
      if (!on[s] || seen[s]) continue;
      let q0 = cols, q1 = -1, r0 = rows, r1 = -1, area = 0, sum = 0, sx = 0, sy = 0;
      stack.push(s); seen[s] = 1;
      while (stack.length) {
        const i = stack.pop(), q = i % cols, r = (i - q) / cols;
        const v = cellLevel(g, i, true);
        area++; sum += v; sx += (q + 0.5) * v; sy += (r + 0.5) * v;
        if (q < q0) q0 = q; if (q > q1) q1 = q; if (r < r0) r0 = r; if (r > r1) r1 = r;
        if (q > 0 && on[i - 1] && !seen[i - 1]) { seen[i - 1] = 1; stack.push(i - 1); }
        if (q < cols - 1 && on[i + 1] && !seen[i + 1]) { seen[i + 1] = 1; stack.push(i + 1); }
        if (r > 0 && on[i - cols] && !seen[i - cols]) { seen[i - cols] = 1; stack.push(i - cols); }
        if (r < rows - 1 && on[i + cols] && !seen[i + cols]) { seen[i + cols] = 1; stack.push(i + cols); }
      }
      // grid units: box corners, weighted center, mean brightness
      list.push({ q0, q1: q1 + 1, r0, r1: r1 + 1, cx: sx / sum, cy: sy / sum, area, mean: sum / area });
    }
    L.cache['trackBlobs' + lv] = { key, list };
    return list;
  },

  draw(L, fx) {
    const p = L.params.track;
    const { ctx, g, k } = fx;
    const b = Layers.bounds(L);

    // 1. The image underneath (modifiers such as Line screen apply to it)
    if (p.image > 0) {
      ctx.globalAlpha = L.opacity * p.image;
      g.image(Layers.imageFor(L, k), b.x, b.y, b.w, b.h);
      ctx.globalAlpha = 1;
    }
  },

  // The tracking marks, drawn on top after modifiers (see Renderer.over)
  drawOver(L, fx) {
    const p = L.params.track;
    const { ctx, k, t, snrNorm } = fx;
    const b = Layers.bounds(L);
    const weak = 1 - snrNorm;
    const step = Math.floor(t * p.updates);          // tracks update in discrete scans

    // 2. Detect blobs, coarse level first
    const tracks = [];
    const levels = Math.round(p.levels);
    for (let lv = 0; lv < levels; lv++) {
      const size = p.cell * Math.pow(2.5, levels - 1 - lv);          // coarse → fine
      const cols = Math.max(1, Math.round(b.w / size)), rows = Math.max(1, Math.round(b.h / size));
      const gw = b.w / cols, gh = b.h / rows;
      const thr = p.threshold + (1 - p.threshold) * 0.3 * lv;      // finer → brighter spots only
      const list = this.blobs(L, lv, cols, rows, Math.min(0.98, thr));
      for (const o of list) {
        const w = (o.q1 - o.q0) * gw, h = (o.r1 - o.r0) * gh;
        if (Math.max(w, h) < p.minSize) continue;
        if (w > b.w * 0.97 && h > b.h * 0.97) continue;               // the whole layer is not a target
        const cx = b.x + o.cx * gw, cy = b.y + o.cy * gh;
        tracks.push({
          lv, x: b.x + o.q0 * gw, y: b.y + o.r0 * gh, w, h, cx, cy, mean: o.mean, area: o.area,
          // stable-ish number from where the target is
          id: 1 + Math.floor(hash3(Math.round(cx / (size * 2)), Math.round(cy / (size * 2)), lv + 11) * 998),
        });
      }
    }
    // Keep the largest tracks of each level first, up to the limit
    tracks.sort((a, c) => a.lv - c.lv || c.area - a.area);
    const keep = [];
    const perLevel = Math.ceil(p.maxTracks / Math.max(1, levels));
    const count = [0, 0, 0];
    for (const tr of tracks) if (count[tr.lv]++ < perLevel) keep.push(tr);

    // 3. Weak signal: jitter, dropouts and false tracks
    const shown = [];
    for (const tr of keep) {
      if (hash3(tr.id, step, 3) < 0.45 * weak * weak) continue;     // lost track
      const j = p.jitter * weak * Math.min(tr.w, tr.h, 40) * 0.35;
      const dx = (hash3(tr.id, step, 5) - 0.5) * 2 * j, dy = (hash3(tr.id, step, 7) - 0.5) * 2 * j;
      shown.push(Object.assign({}, tr, { x: tr.x + dx, y: tr.y + dy, cx: tr.cx + dx, cy: tr.cy + dy, ghost: false }));
    }
    const nFalse = Math.round(p.falseTracks * 30 * weak * weak);
    for (let i = 0; i < nFalse; i++) {
      const s = p.cell * (0.6 + 2.4 * hash3(i, step, 13));
      const x = b.x + hash3(i, step, 17) * (b.w - s), y = b.y + hash3(i, step, 19) * (b.h - s);
      const h = s * (0.7 + 0.8 * hash3(i, step, 23));
      shown.push({ x, y, w: s, h, cx: x + s / 2, cy: y + h / 2, mean: hash3(i, step, 29), id: 1 + Math.floor(hash3(i, step, 31) * 998), ghost: true });
    }

    // 4. Draw boxes, center dots and labels in the palette's brightest color
    ctx.globalAlpha = L.opacity;
    const color = Palette.css[255];
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = Math.max(p.lineWidth, 1 / k);
    ctx.beginPath();
    for (const s of shown) if (!s.ghost) ctx.rect(s.x, s.y, s.w, s.h);
    ctx.stroke();
    if (shown.some((s) => s.ghost)) {                 // false tracks: fainter
      ctx.globalAlpha = L.opacity * 0.55;
      ctx.beginPath();
      for (const s of shown) if (s.ghost) ctx.rect(s.x, s.y, s.w, s.h);
      ctx.stroke();
      ctx.globalAlpha = L.opacity;
    }
    if (p.centerDot) {
      const d = Math.max(1.5, p.lineWidth * 1.8);
      for (const s of shown) ctx.fillRect(s.cx - d / 2, s.cy - d / 2, d, d);
    }
    if (p.labels !== 'off') {
      ctx.font = `${p.labelSize}px "IBM Plex Mono", monospace`;
      ctx.textBaseline = 'bottom';
      for (const s of shown) {
        if (s.w < p.labelSize * 2.2) continue;         // too small to carry a label
        const text = p.labels === 'id' ? 'TRK ' + String(s.id).padStart(3, '0')
          : p.labels === 'xy' ? `x${Math.round(s.cx)} y${Math.round(s.cy)}`
          : s.mean.toFixed(4);
        ctx.globalAlpha = L.opacity * (s.ghost ? 0.55 : 1);
        ctx.fillText(text, s.x + 1, s.y - 1);
      }
    }
    ctx.globalAlpha = 1;
  },
});
