// =====================================================================
// ui/thumbs.js — friendly names, one-line descriptions and small
// pictures (SVG) for each render mode. Used by the effect card and the
// effect picker, so people choose by how an effect looks.
// =====================================================================

const EFFECT_INFO = {
  plain:         { name: 'Plain',         desc: 'The image as it is',                    helper: 'No effect. Useful for backgrounds and type.' },
  particles:     { name: 'Particles',     desc: 'Image turns into drifting dots',        helper: 'The image becomes points that drift with signal noise.' },
  sstv:          { name: 'SSTV',          desc: 'Drawn line by line, like slow-scan TV', helper: 'A scan line paints the image row by row, with sync errors.' },
  waterfall:     { name: 'Waterfall',     desc: 'Scrolls like a radio spectrum',         helper: 'The image flows down like a spectrum waterfall display.' },
  ascii:         { name: 'ASCII',         desc: 'Rebuilt from text characters',          helper: 'Brightness is drawn with characters, like a teletype.' },
  constellation: { name: 'Constellation', desc: 'Points snap to a QAM grid',             helper: 'Each cell becomes a QAM symbol; noise scatters the points.' },
  quantize:      { name: 'Quantize',      desc: 'Fewer levels, stepped like an ADC',     helper: 'Fewer brightness levels when the signal is weak.' },
  track:         { name: 'Target track',  desc: 'Boxes lock onto bright areas',          helper: 'Bright areas are tracked with boxes, like a track-while-scan radar. Weak signal: jitter and false tracks.' },
  blocks:        { name: 'Resource blocks', desc: 'A 5G grid lights up in blocks',     helper: 'Blocks over bright areas light up like an LTE / 5G scheduler. Weak signal: a busier, restless grid.' },
  halftone:      { name: 'Halftone',      desc: 'Printed in dots, like a poster',        helper: 'The image becomes a print screen of dots. Pick original colours, the palette, or black ink on paper.' },
  duotone:       { name: 'Duotone',       desc: 'Two colours, like a gig poster',        helper: 'Every tone becomes a mix of two colours you choose.' },
  radar:         { name: 'Radar',         desc: 'Revealed by a rotating sweep',          helper: 'A radar beam sweeps around and leaves a fading trail.' },
};

function effectName(mode) {
  return (EFFECT_INFO[mode] && EFFECT_INFO[mode].name) || (Effects.modes[mode] ? Effects.modes[mode].label : mode);
}

const Thumbs = {
  // SVG markup for a mode, drawn in a w × h box
  svg(kind, w, h) {
    const R = '#FF4630';
    let s = '';
    if (kind === 'plain') {
      s = `<circle cx="${w / 2}" cy="${h / 2}" r="${h * 0.32}" fill="${R}"/><rect y="${h * 0.75}" width="${w}" height="${h * 0.25}" fill="#2A0B08"/>`;
    } else if (kind === 'particles') {
      const st = Math.max(4, Math.round(h / 11));
      for (let y = st; y < h; y += st) for (let x = st; x < w; x += st) {
        const d = Math.hypot(x - w / 2, y - h / 2);
        if (d < h * 0.42) s += `<circle cx="${x + ((x * y) % 3 - 1)}" cy="${y}" r="${Math.max(0.5, (1.7 - d / h) * st / 7).toFixed(2)}" fill="${R}"/>`;
      }
    } else if (kind === 'sstv') {
      const st = Math.max(3, Math.round(h / 19));
      for (let y = 0; y < h; y += st) {
        const l = Math.max(0, h * 0.38 - Math.abs(y - h / 2)) * 2.4;
        s += `<rect x="${w / 2 - l / 2 + ((y * 13) % 9)}" y="${y}" width="${l}" height="${st * 0.6}" fill="${R}" opacity="${0.5 + ((y / st) % 3) * 0.2}"/>`;
      }
      s += `<rect y="${h * 0.62}" width="${w}" height="1.5" fill="#EFE9DC"/>`;
    } else if (kind === 'waterfall') {
      const st = Math.max(3, Math.round(h / 15));
      for (let x = 0; x < w; x += st) for (let y = 0; y < h; y += st) {
        const v = Math.exp(-((x - w / 2) ** 2) / (2 * (w * 0.12) ** 2));
        if (v > 0.08) s += `<rect x="${x}" y="${y}" width="${st - 1}" height="${st - 1}" fill="${R}" opacity="${(v * (0.6 + ((x + y) % 7) / 14)).toFixed(2)}"/>`;
      }
    } else if (kind === 'ascii') {
      const rows = ['  .:-=+*#', ' .:=*#%@%', '.:=*#%@@#', ' .:=*##*=', '  .:-==-:'];
      const fs = h / 7;
      rows.forEach((r, i) => {
        s += `<text x="${w / 2}" y="${h / 2 + (i - 2) * fs * 1.1 + fs * 0.35}" font-family="IBM Plex Mono, monospace" font-size="${fs.toFixed(1)}" fill="${R}" text-anchor="middle" xml:space="preserve">${r}</text>`;
      });
    } else if (kind === 'halftone') {
      const st = Math.max(5, Math.round(h / 9));
      for (let y = st / 2; y < h; y += st) for (let x = st / 2; x < w; x += st) {
        const d = Math.hypot(x - w / 2, y - h / 2) / (h * 0.55);
        const r = Math.max(0, (1 - d)) * st * 0.55;
        if (r > 0.4) s += `<circle cx="${x}" cy="${y}" r="${r.toFixed(2)}" fill="${R}"/>`;
      }
    } else if (kind === 'duotone') {
      s = `<rect width="${w}" height="${h}" fill="#1f1b4d"/><circle cx="${w / 2}" cy="${h / 2}" r="${h * 0.34}" fill="#ff6b5c"/><circle cx="${w / 2 + h * 0.08}" cy="${h / 2 - h * 0.06}" r="${h * 0.16}" fill="#ffb3a8"/>`;
    } else if (kind === 'blocks') {
      const c = h / 6;
      s = `<circle cx="${w / 2}" cy="${h / 2}" r="${h * 0.36}" fill="#55524B"/>`;
      for (const [q, r, f] of [[-2, -2, 1], [-1, -2, 1], [0, -1, 0], [-1, 0, 1], [1, 0, 1], [1, 1, 0], [-2, 1, 1]]) {
        const X = w / 2 + q * c, Y = h / 2 + r * c;
        s += f ? `<rect x="${X}" y="${Y}" width="${c}" height="${c}" fill="${R}" opacity="0.85"/>` : `<rect x="${X}" y="${Y}" width="${c}" height="${c}" fill="none" stroke="#B8B2A6" stroke-width="1"/>`;
      }
    } else if (kind === 'track') {
      const boxes = [[0.3, 0.2, 0.4, 0.6], [0.36, 0.28, 0.12, 0.16], [0.52, 0.48, 0.1, 0.14], [0.62, 0.22, 0.14, 0.12], [0.2, 0.6, 0.08, 0.1]];
      s = `<circle cx="${w / 2}" cy="${h / 2}" r="${h * 0.3}" fill="#2A0B08"/>`;
      for (const [x, y, bw, bh] of boxes) {
        const X = w / 2 - h * 0.5 + x * h, Y = y * h;
        s += `<rect x="${X}" y="${Y}" width="${bw * h}" height="${bh * h}" fill="none" stroke="${R}" stroke-width="1"/><rect x="${X + bw * h / 2 - 1}" y="${Y + bh * h / 2 - 1}" width="2" height="2" fill="${R}"/>`;
      }
    } else if (kind === 'constellation') {
      for (const a of [-3, -1, 1, 3]) for (const b of [-3, -1, 1, 3]) {
        const cx = w / 2 + a * h * 0.11, cy = h / 2 + b * h * 0.11;
        for (let k = 0; k < 4; k++) s += `<circle cx="${cx + ((k * 7 + a * 3 + 20) % 5 - 2) * h / 80}" cy="${cy + ((k * 5 + b * 3 + 20) % 5 - 2) * h / 80}" r="${Math.max(0.6, h / 64)}" fill="${R}"/>`;
      }
      s += `<path d="M${w / 2} ${h * 0.05}V${h * 0.95}M${w / 2 - h * 0.45} ${h / 2}H${w / 2 + h * 0.45}" stroke="#55524B" stroke-width="1"/>`;
    } else if (kind === 'quantize') {
      let d = 'M0 ' + h;
      for (let i = 0; i < 8; i++) {
        const x = i * w / 8, y = h - h * 0.08 - Math.round(Math.sin(i / 7 * Math.PI) * 4) * (h * 0.84) / 4;
        d += ` L${x} ${y} L${x + w / 8} ${y}`;
      }
      s = `<path d="${d} L${w} ${h}Z" fill="${R}" opacity="0.85"/>`;
    } else if (kind === 'radar') {
      const cx = w / 2, cy = h / 2, r = h * 0.44;
      for (let i = 1; i <= 3; i++) s += `<circle cx="${cx}" cy="${cy}" r="${r * i / 3}" fill="none" stroke="#55524B" stroke-width="1"/>`;
      const a0 = -Math.PI / 2, a1 = a0 + 1.1;
      s += `<path d="M${cx} ${cy}L${cx + r * Math.cos(a0)} ${cy + r * Math.sin(a0)}A${r} ${r} 0 0 1 ${cx + r * Math.cos(a1)} ${cy + r * Math.sin(a1)}Z" fill="${R}" opacity="0.35"/>`;
      s += `<line x1="${cx}" y1="${cy}" x2="${cx + r * Math.cos(a1)}" y2="${cy + r * Math.sin(a1)}" stroke="${R}" stroke-width="1.5"/>`;
      s += `<circle cx="${cx + r * 0.55}" cy="${cy - r * 0.1}" r="${h / 30}" fill="${R}"/>`;
    }
    return `<svg viewBox="0 0 ${w} ${h}" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid slice"><rect width="${w}" height="${h}" fill="#050505"/>${s}</svg>`;
  },
};
