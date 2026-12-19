// =====================================================================
// splash.js — the opening screen: the relic logo bumper.
//
// Scene 1: the mark's halftone dots fade in one by one in the centre,
//          starting at the afterglow source and spreading outward.
// Scene 2: the finished mark slides left to its place in the logo, then
//          the letters r-e-l-i-c appear one by one toward the right; the
//          round dot of the "i" lands with its letter.
// Then the whole screen fades into the app. Click or press any key to skip.
//
// Drawn on a <canvas> from the logo's own geometry (font units, same as
// the SVG logo files), with plain JS — no p5 — so it runs while the app
// loads underneath. "Reduce motion" shows the finished logo without motion.
// =====================================================================

(function () {
  const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const END = reduced ? 900 : 3500;          // ms until the screen starts fading into the app
  const OUT = reduced ? 300 : 600;           // fade-out length

  // --- Logo geometry (font units; y grows downward, baseline at y = 0) ---
  const MR = 370, GAP = 208, CY = -360;      // mark radius, mark–word gap, mark centre
  const WORD_W = 1873, TOTAL = 2 * MR + GAP + WORD_W;
  const DOT = { cx: 1235.5, cy: -668.5, r: 65 };   // round dot of the "i", in word units
  const LETTERS = [                          // Instrument Sans 500 outlines (y-up), x offset in the word
    [0, 'M73 0V510H172V411Q191 459 226 486Q270 520 331 520Q354 520 363 516V418Q358 420 349.0 420.5Q340 421 327 421Q252 421 214.5 382.0Q177 343 177 266V0Z'],
    [353, 'M293 -10Q216 -10 157.5 24.0Q99 58 66.0 118.0Q33 178 33 256Q33 335 65.5 394.5Q98 454 157.0 487.0Q216 520 292 520Q366 520 420.5 488.5Q475 457 504.5 401.0Q534 345 534 268Q534 256 533.5 245.5Q533 235 531 224H140Q146 160 180 120Q221 71 295 71Q340 71 373.0 89.5Q406 108 422 144H520Q495 72 435.5 31.0Q376 -10 293 -10ZM141 302H431Q425 362 395 396Q358 439 292 439Q221 439 180 391Q150 356 141 302Z'],
    [890, 'M73 0V720H177V0Z'],
    [1110, 'M73 0V510H177V0Z'],
    [1330, 'M285 -10Q212 -10 155.0 24.5Q98 59 65.5 119.0Q33 179 33 256Q33 333 65.5 392.5Q98 452 155.0 486.0Q212 520 284 520Q345 520 393.0 497.0Q441 474 472.0 433.0Q503 392 512 336H414Q404 381 370.5 408.0Q337 435 286 435Q242 435 209.0 413.0Q176 391 158.0 351.0Q140 311 140 256Q140 202 158.0 161.0Q176 120 209.0 97.5Q242 75 287 75Q336 75 370.5 101.5Q405 128 415 173H513Q503 118 471.5 77.0Q440 36 392.0 13.0Q344 -10 285 -10Z'],
  ].map(([x, d]) => [x, new Path2D(d)]);
  const I_INDEX = 3;                         // r e l i c

  // Afterglow halftone dots: largest near a source below-left of the centre
  const dots = [];
  {
    const cells = 13, cell = 2 * MR / cells, sx = MR - 0.18 * MR, sy = CY + 0.18 * MR;
    let seed = 4;
    const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (let j = -1; j <= cells + 1; j++) {
      for (let i = -1; i <= cells + 1; i++) {
        const x = i * cell + (j % 2 ? cell / 2 : 0), y = CY - MR + j * cell;
        const rr = cell * (0.06 + 0.64 * Math.pow(Math.max(0, 1 - Math.hypot(x - sx, y - sy) / (1.25 * MR)), 1.4));
        if (rr > 0.02 * cell && Math.hypot(x - MR, y - CY) < MR + rr) {
          dots.push({ x, y, r: rr, d: Math.hypot(x - sx, y - sy) / (1.6 * MR) + (rand() - 0.5) * 0.16 });
        }
      }
    }
    const lo = Math.min(...dots.map((o) => o.d)), hi = Math.max(...dots.map((o) => o.d));
    for (const o of dots) o.start = 250 + 1450 * (o.d - lo) / (hi - lo);   // ms
  }

  // --- Timing (ms), matches relic-bumper.mp4 ---
  const SLIDE = [1950, 750], LETTER0 = 2450, STAGGER = 110;
  const easeOut = (t) => { t = Math.min(1, Math.max(0, t)); return 1 - Math.pow(1 - t, 3); };
  const easeIO = (t) => { t = Math.min(1, Math.max(0, t)); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
  const easeBack = (t) => { t = Math.min(1, Math.max(0, t)); const c = 1.9; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };

  // --- DOM ---
  const root = document.createElement('div');
  root.id = 'splash';
  const cnv = document.createElement('canvas');
  const skip = document.createElement('div');
  skip.className = 'splash-skip';
  skip.textContent = 'click to skip';
  root.append(cnv, skip);
  document.body.appendChild(root);
  const ctx = cnv.getContext('2d');

  let W = 0, H = 0, S = 1, OX = 0, OY = 0;
  function resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    W = window.innerWidth; H = window.innerHeight;
    cnv.width = Math.round(W * dpr); cnv.height = Math.round(H * dpr);
    cnv.style.width = W + 'px'; cnv.style.height = H + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    S = Math.min(860, W * 0.6) / TOTAL;      // lockup width on screen
    OX = (W - TOTAL * S) / 2;
    OY = H / 2 + 375 * S;                    // vertical centre of the lockup
  }
  resize();
  window.addEventListener('resize', resize);

  const INK = '#0a0a0a', PAPER = '#efe9dc';
  function draw(t) {
    ctx.fillStyle = PAPER;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = INK;
    // Scene 1 — mark, centred, slides left in scene 2
    const dx = (W / 2 - (OX + MR * S)) * (1 - easeIO((t - SLIDE[0]) / SLIDE[1]));
    ctx.save();
    ctx.translate(OX + dx, OY);
    ctx.scale(S, S);
    ctx.beginPath(); ctx.arc(MR, CY, MR, 0, Math.PI * 2); ctx.clip();
    for (const o of dots) {
      const e = easeOut((t - o.start) / 380);
      if (e <= 0) continue;
      ctx.globalAlpha = e;
      ctx.beginPath(); ctx.arc(o.x, o.y, o.r * (0.35 + 0.65 * e), 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
    // Scene 2 — letters one by one toward the right, then the dot of the "i"
    const base = OX + (2 * MR + GAP) * S;
    LETTERS.forEach(([lx, path], k) => {
      const e = easeOut((t - LETTER0 - k * STAGGER) / 400);
      if (e <= 0) return;
      ctx.save();
      ctx.globalAlpha = e;
      ctx.translate(base + lx * S - (1 - e) * 22 * (S / 0.305), OY);
      ctx.scale(S, -S);
      ctx.fill(path);
      ctx.restore();
    });
    const e = easeBack((t - LETTER0 - I_INDEX * STAGGER - 120) / 400);
    if (e > 0) {
      ctx.globalAlpha = Math.min(1, e * 1.5);
      ctx.beginPath(); ctx.arc(base + DOT.cx * S, OY + DOT.cy * S, DOT.r * S * e, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1;
    }
  }

  let done = false, t0 = null, outTimer = null;
  function frame(now) {
    if (done) return;
    if (t0 === null) t0 = now;
    draw(reduced ? 1e6 : now - t0);          // reduce motion: the finished logo
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  function fadeOut(ms) {
    if (done || root.style.opacity === '0') return;
    clearTimeout(outTimer);
    root.style.transition = `opacity ${ms}ms ease`;
    root.style.opacity = '0';
    outTimer = setTimeout(finish, ms);
  }
  function finish() {
    if (done) return;
    done = true;
    root.remove();
    window.removeEventListener('keydown', onKey, true);
    window.removeEventListener('resize', resize);
  }
  outTimer = setTimeout(() => fadeOut(OUT), END);

  // any click or key skips; the key is swallowed so it doesn't also trigger an app shortcut
  root.addEventListener('pointerdown', () => fadeOut(300));
  function onKey(e) {
    e.stopPropagation(); e.preventDefault();
    fadeOut(300);
  }
  window.addEventListener('keydown', onKey, true);
})();
