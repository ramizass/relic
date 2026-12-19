// =====================================================================
// effects/blocks.js — render mode "Resource blocks".
//
// LTE and 5G share the air in a time × frequency grid of "resource
// blocks". Every few milliseconds a scheduler hands blocks out to users;
// on a spectrum display the allocated blocks light up while the rest of
// the grid stays empty.
//
// Here the layer is that grid: blocks over bright areas are the ones the
// scheduler can allocate. At every update some of them light up as solid
// accent blocks (the image shows through them), a few are only reserved
// (outlined), the very brightest spots are marked in a second color, and
// small readings with a red dot float over the image.
//
// The shared SNR moves it: a weak signal means a busy, restless scheduler
// (more blocks, faster changes, stray blocks in empty space); a strong
// signal means a calm grid with few blocks.
// =====================================================================

Effects.registerMode('blocks', {
  label: 'Resource blocks',
  params: {
    image:     { label: 'Image', type: 'range', min: 0, max: 1, step: 0.05, default: 1 },
    block:     { label: 'Block size (px)', type: 'range', min: 12, max: 160, step: 2, default: 70 },
    threshold: { label: 'Threshold', type: 'range', min: 0.05, max: 0.95, step: 0.01, default: 0.35 },
    load:      { label: 'Load', type: 'range', min: 0, max: 1, step: 0.05, default: 0.2 },
    reserved:  { label: 'Reserved (outlines)', type: 'range', min: 0, max: 1, step: 0.05, default: 0.3 },
    updates:   { label: 'Updates / loop', type: 'range', min: 2, max: 48, step: 1, default: 12 },

    color:     { label: 'Block colour', type: 'color', default: '#ff8a4c' },
    fill:      { label: 'Block opacity', type: 'range', min: 0.1, max: 1, step: 0.05, default: 0.85 },
    showThrough: { label: 'Image in blocks', type: 'range', min: 0, max: 1, step: 0.05, default: 0.6 },

    peakColor: { label: 'Peak colour', type: 'color', default: '#7a5cff' },
    peaks:     { label: 'Peak marks', type: 'range', min: 0, max: 24, step: 1, default: 6 },

    readings:  { label: 'Readings', type: 'range', min: 0, max: 40, step: 1, default: 8 },
    labelSize: { label: 'Reading size', type: 'range', min: 5, max: 18, step: 0.5, default: 8 },
  },

  draw(L, fx) {
    const p = L.params.blocks;
    const { ctx, g, k, t, snrNorm } = fx;
    const b = Layers.bounds(L);
    const weak = 1 - snrNorm;
    const img = Layers.imageFor(L, k);
    // a weak signal makes the scheduler restless: up to 2× more updates
    const step = Math.floor(t * Math.round(p.updates * (1 + weak)));

    // 1. The image
    if (p.image > 0) {
      ctx.globalAlpha = L.opacity * p.image;
      g.image(img, b.x, b.y, b.w, b.h);
    }

    // 2. Pick blocks on the grid (snapped to the canvas so blocks line up across layers)
    const B = p.block;
    const cols = Math.max(1, Math.round(b.w / B)), rows = Math.max(1, Math.round(b.h / B));
    const gw = b.w / cols, gh = b.h / rows;
    const grid = sampleGrid(L, 'blocks', cols, rows);
    const load = Math.min(1, p.load * (0.6 + 0.8 * weak));
    const filled = [], outlined = [];
    for (let r = 0; r < rows; r++) {
      for (let q = 0; q < cols; q++) {
        const i = r * cols + q;
        const v = cellLevel(grid, i, true);
        // neighbours often share a decision → allocations come in small groups
        const h = 0.55 * hash3(q >> 1, r >> 1, step) + 0.45 * hash3(q, r, step);
        const eligible = v >= p.threshold;
        // stray allocations in empty space only when the signal is weak
        const stray = !eligible && hash3(q, r, step + 5) < 0.015 * weak * weak;
        if (eligible && h < load) filled.push(q, r);
        else if (stray) filled.push(q, r);
        else if (eligible && h < load + (1 - load) * p.reserved * 0.4) outlined.push(q, r);
      }
    }

    const x = (q) => b.x + q * gw, y = (r) => b.y + r * gh;

    // 3. Filled blocks, with the image showing through them
    if (filled.length) {
      ctx.save();
      ctx.beginPath();
      for (let i = 0; i < filled.length; i += 2) ctx.rect(x(filled[i]), y(filled[i + 1]), gw + 0.5, gh + 0.5);
      ctx.globalAlpha = L.opacity * p.fill;
      ctx.fillStyle = p.color;
      ctx.fill();
      if (p.showThrough > 0 && p.image > 0) {
        ctx.clip();
        ctx.globalAlpha = L.opacity * p.showThrough * p.image;
        ctx.globalCompositeOperation = 'screen';
        g.image(img, b.x, b.y, b.w, b.h);
      }
      ctx.restore();
    }

    // 4. Reserved blocks: thin outlines
    if (outlined.length) {
      ctx.globalAlpha = L.opacity * 0.7;
      ctx.strokeStyle = Palette.css[200];
      ctx.lineWidth = Math.max(1, 1 / k);
      ctx.beginPath();
      for (let i = 0; i < outlined.length; i += 2) ctx.rect(x(outlined[i]), y(outlined[i + 1]), gw, gh);
      ctx.stroke();
    }

    // 5. Peak marks: soft spots in the second color on the brightest points
    //    (local maxima of a fine grid, strongest first, kept apart from each other)
    if (p.peaks > 0) {
      const pc = Math.max(3, Math.round(cols * 4)), pr = Math.max(3, Math.round(rows * 4));
      const fine = sampleGrid(L, 'blocksPeak', pc, pr);
      const pw = b.w / pc, ph = b.h / pr;
      const cand = [];
      for (let r = 1; r < pr - 1; r++) {
        for (let q = 1; q < pc - 1; q++) {
          const v = cellLevel(fine, r * pc + q, true);
          if (v < 0.6) continue;
          let top = true;
          for (let dr = -1; dr <= 1 && top; dr++) for (let dq = -1; dq <= 1; dq++) {
            if ((dr || dq) && cellLevel(fine, (r + dr) * pc + q + dq, true) > v) { top = false; break; }
          }
          if (top) cand.push([v, q, r]);
        }
      }
      cand.sort((a, c) => c[0] - a[0]);
      const picked = [], minD = Math.max(pw, ph) * 6;
      for (const c of cand) {
        if (picked.length >= p.peaks) break;
        if (picked.every((o) => Math.hypot(o[1] - c[1], (o[2] - c[2]) * ph / pw) * pw > minD)) picked.push(c);
      }
      ctx.save();
      ctx.fillStyle = p.peakColor;
      ctx.shadowColor = p.peakColor;
      ctx.shadowBlur = Math.max(pw, ph) * 0.8 * k;
      for (const [v, q, r] of picked) {
        // a weak signal makes the spots flicker
        if (hash3(q, r, step + 61) < 0.3 * weak) continue;
        ctx.globalAlpha = L.opacity * 0.85;
        ctx.beginPath();
        ctx.ellipse(b.x + (q + 0.5) * pw, b.y + (r + 0.5) * ph, pw * 0.9, ph * 0.75, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 6. Readings: small numbers with a red dot, moved at every update
    const n = Math.round(p.readings);
    if (n > 0) {
      ctx.font = `${p.labelSize}px "IBM Plex Mono", monospace`;
      ctx.textBaseline = 'middle';
      const d = Math.max(1.5, p.labelSize * 0.3);
      for (let i = 0; i < n; i++) {
        const px = b.x + hash3(i, step, 41) * b.w * 0.92, py = b.y + hash3(i, step, 43) * b.h;
        const a = Math.floor(hash3(i, step, 47) * (10 + 90 * weak)), c = Math.floor(hash3(i, step, 53) * 100);
        ctx.globalAlpha = L.opacity;
        ctx.fillStyle = '#ff3b30';
        ctx.fillRect(px - d / 2, py + p.labelSize * 0.55, d, d);
        ctx.fillStyle = Palette.css[230];
        ctx.fillText(`0.${String(a).padStart(4, '0')}.${String(c).padStart(2, '0')}`, px, py);
      }
    }
    ctx.globalAlpha = 1;
  },
});
