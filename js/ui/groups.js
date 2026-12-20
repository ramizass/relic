// =====================================================================
// ui/groups.js — how each effect's settings are grouped in the inspector.
// [['Group', ['param', …]], …]. Settings not listed go into the first group.
// 'Advanced' is folded away by default.
// =====================================================================

const PARAM_GROUPS = {
  track: [
    ['', ['image']],
    ['Detection', ['threshold', 'cell', 'levels']],
    ['Marks', ['labels', 'centerDot', 'lineWidth']],
    ['Signal', ['falseTracks', 'jitter']],
    ['Advanced', ['minSize', 'maxTracks', 'labelSize', 'updates']],
  ],
  blocks: [
    ['Grid', ['block', 'threshold', 'load', 'reserved']],
    ['Colour', ['color', 'fill', 'showThrough', 'image']],
    ['Peaks', ['peakColor', 'peaks']],
    ['Readings', ['readings', 'labelSize']],
    ['Advanced', ['updates']],
  ],
  interference: [
    ['Style', ['placement', 'style']],
    ['Waves', ['wavelength', 'lineWidth', 'speed', 'intensity']],
    ['Sources', ['ax', 'ay', 'bx', 'by']],
    ['Advanced', ['snrLink']],
  ],
  radar: [
    ['Sweep', ['direction', 'turns', 'persistence', 'floor', 'glow']],
    ['Display', ['scope', 'rings', 'clutter']],
    ['Advanced', ['cx', 'cy']],
  ],
  sstv: [
    ['Scan', ['direction', 'lines', 'gap', 'scanLine']],
    ['Trail', ['persistence', 'floor', 'glow']],
    ['Errors', ['jitter', 'slant']],
  ],
  particles: [
    ['Particles', ['shape', 'step', 'size', 'threshold']],
    ['Motion', ['maxDrift', 'coherence']],
    ['Image', ['baseImage', 'noiseFloor']],
  ],
  ascii: [
    ['Characters', ['charset', 'cell', 'threshold', 'autoLevel']],
    ['Signal', ['contrast', 'flicker', 'errors']],
  ],
  waterfall: [
    ['Grid', ['bins', 'rows', 'rowLines']],
    ['Signal', ['gain', 'noise', 'contrast', 'speed']],
  ],
  constellation: [
    ['Grid', ['grid', 'dotScale', 'threshold', 'autoLevel']],
    ['Noise', ['samples', 'spread', 'marks']],
  ],
  quantize: [
    ['Levels', ['dither', 'bitsMin', 'bitsMax']],
    ['Image', ['pixel', 'contrast', 'autoLevel']],
  ],
  halftone: [
    ['Screen', ['cell', 'angle', 'shape', 'size']],
    ['Colour', ['colour', 'contrast']],
    ['Signal', ['wobble']],
  ],
  duotone: [['Colours', ['shadow', 'highlight']], ['Tone', ['contrast', 'balance']]],
  // modifiers and overlays
  zoom: [['', ['motion', 'amount', 'crop']], ['Focus', ['focusX', 'focusY']]],
  vhs: [['Tape', ['chroma', 'wobble', 'tracking']], ['Picture', ['scanlines', 'noise']]],
  halo: [['Position', ['placement', 'x', 'y']], ['Glow', ['radius', 'intensity', 'rings']]],
  ghosting: [['Echoes', ['echoes', 'delay', 'angle']], ['Strength', ['strength', 'decay', 'snrLink']]],
  packetloss: [['Loss', ['block', 'loss', 'burst', 'steps']], ['Repair', ['drop', 'smear', 'shift']]],
};
