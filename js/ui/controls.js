// =====================================================================
// ui/controls.js — small helpers that build panel controls.
// Every control is bound to obj[key]: changing it changes the value directly.
//
//   section   title row (+ optional "reset") and a container for controls
//   slider    label + typed number + range
//   toggle    label + on/off switch
//   select    label + dropdown
//   color     label + swatch + hex field
//   segmented a row of mutually exclusive buttons
// =====================================================================

const Controls = {
  el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  },

  svg(markup) {
    const t = document.createElement('template');
    t.innerHTML = markup.trim();
    return t.content.firstChild;
  },

  button(parent, label, fn, cls) {
    const b = this.el('button', cls || '', label);
    b.addEventListener('click', (e) => { e.stopPropagation(); fn(e); b.blur(); });
    if (parent) parent.appendChild(b);
    return b;
  },

  // A group of controls with a small uppercase title.
  // opts: { action: 'reset', onAction: fn, cls: 'tight' }
  section(parent, title, opts = {}) {
    const g = this.el('div', 'group ' + (opts.cls || ''));
    if (title) {
      const h = this.el('div', 'sec-head');
      h.appendChild(this.el('span', '', title));
      if (opts.onAction) {
        const a = this.button(h, opts.action || 'reset', opts.onAction, 'act');
        a.title = opts.actionTitle || 'Restore default values';
      }
      g.appendChild(h);
    }
    parent.appendChild(g);
    return g;
  },

  helper(parent, text) {
    const h = this.el('div', 'helper', text);
    parent.appendChild(h);
    return h;
  },

  decimals(step) { return step < 1 ? (String(step).split('.')[1] || '').length : 0; },

  // spec: { label, min, max, step, heavy, fmt, unit }
  // heavy → value applied when the slider is released (for expensive updates)
  slider(parent, obj, key, spec, onChange) {
    const wrap = this.el('div', 'slider');
    const row = this.el('div', 'ctl-row');
    row.appendChild(this.el('span', 'label', spec.label));
    const num = this.el('input', 'num');
    num.type = 'text';
    num.inputMode = 'decimal';
    num.title = 'Click to type a value';
    row.appendChild(num);
    const inp = this.el('input');
    Object.assign(inp, { type: 'range', min: spec.min, max: spec.max, step: spec.step, value: obj[key] });
    const dec = this.decimals(spec.step);
    const show = () => {
      const v = +inp.value;
      num.value = spec.fmt ? spec.fmt(v) : v.toFixed(dec) + (spec.unit || '');
      inp.style.setProperty('--p', ((v - spec.min) / (spec.max - spec.min) * 100) + '%');
    };
    const apply = () => { obj[key] = +inp.value; if (onChange) onChange(); };
    show();
    inp.addEventListener('input', () => { show(); if (!spec.heavy) apply(); });
    inp.addEventListener('change', () => { if (spec.heavy) apply(); inp.blur(); });
    // Typing a number: Enter or leaving the field applies it
    const commitTyped = () => {
      const v = parseFloat(num.value.replace(',', '.'));
      if (!isNaN(v)) {
        const clamped = Math.min(spec.max, Math.max(spec.min, Math.round(v / spec.step) * spec.step));
        inp.value = clamped;
        apply();
        inp.dispatchEvent(new Event('change', { bubbles: true }));
      }
      show();
    };
    num.addEventListener('focus', () => { num.value = (+inp.value).toFixed(dec); num.select(); });
    num.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { commitTyped(); num.blur(); }
      if (e.key === 'Escape') { show(); num.blur(); }
      e.stopPropagation();
    });
    num.addEventListener('blur', commitTyped);
    wrap.append(row, inp);
    parent.appendChild(wrap);
    inp._show = show;
    return inp;
  },

  toggle(parent, obj, key, label, onChange) {
    const row = this.el('label', 'toggle');
    row.appendChild(this.el('span', 'label', label));
    const inp = this.el('input');
    inp.type = 'checkbox';
    inp.checked = !!obj[key];
    inp.addEventListener('change', () => { obj[key] = inp.checked; if (onChange) onChange(); });
    row.append(inp, this.el('span', 'switch'));
    parent.appendChild(row);
    return inp;
  },

  // options: { 'Shown text': value }
  select(parent, obj, key, label, options, onChange) {
    const row = this.el('div', 'select-row' + (label ? '' : ' full'));
    row.appendChild(this.el('span', 'label', label || ''));
    const sel = this.el('select');
    for (const [text, value] of Object.entries(options)) {
      const o = this.el('option', '', text);
      o.value = String(value);
      o._raw = value;                         // keep the original type
      o.selected = obj[key] === value;
      sel.appendChild(o);
    }
    sel.addEventListener('change', () => {
      obj[key] = sel.options[sel.selectedIndex]._raw;
      sel.blur();
      if (onChange) onChange();
    });
    row.appendChild(sel);
    parent.appendChild(row);
    return sel;
  },

  color(parent, obj, key, label, onChange) {
    const row = this.el('div', 'color-row');
    const sw = this.el('input');
    sw.type = 'color';
    sw.value = obj[key];
    const hex = this.el('input', 'hex');
    hex.type = 'text';
    hex.value = obj[key].toUpperCase();
    hex.maxLength = 7;
    sw.addEventListener('input', () => {
      obj[key] = sw.value;
      hex.value = sw.value.toUpperCase();
      if (onChange) onChange();
    });
    const commitHex = () => {
      let v = hex.value.trim();
      if (!v.startsWith('#')) v = '#' + v;
      if (/^#[0-9a-f]{6}$/i.test(v)) {
        obj[key] = v.toLowerCase();
        sw.value = obj[key];
        if (onChange) onChange();
        sw.dispatchEvent(new Event('change', { bubbles: true }));
      }
      hex.value = obj[key].toUpperCase();
    };
    hex.addEventListener('keydown', (e) => { if (e.key === 'Enter') hex.blur(); e.stopPropagation(); });
    hex.addEventListener('blur', commitHex);
    row.append(sw, this.el('span', 'label', label), hex);
    parent.appendChild(row);
    return sw;
  },

  // options: [[text, value], …]
  segmented(parent, label, options, value, onPick) {
    const wrap = this.el('div', 'seg-wrap');
    if (label) wrap.appendChild(this.el('span', 'label', label));
    const seg = this.el('div', 'seg');
    const btns = options.map(([text, v]) => {
      const b = this.button(seg, text, () => {
        btns.forEach((x) => x.classList.toggle('on', x === b));
        onPick(v);
      });
      b.classList.toggle('on', v === value);
      return b;
    });
    wrap.appendChild(seg);
    parent.appendChild(wrap);
    wrap.buttons = btns;
    return wrap;
  },

  // Build sliders / selects / toggles from an effect's params schema
  fromSchema(parent, schema, obj, onChange) {
    for (const [key, spec] of Object.entries(schema)) {
      if (spec.type === 'select') this.select(parent, obj, key, spec.label, spec.options, onChange);
      else if (spec.type === 'check') this.toggle(parent, obj, key, spec.label, onChange);
      else if (spec.type === 'color') this.color(parent, obj, key, spec.label, () => { if (onChange) onChange(); History.commitSoon(); });
      else this.slider(parent, obj, key, spec, onChange);
    }
  },

  // Run fn at most once every `ms` after the last call (for color pickers etc.)
  debounce(fn, ms) {
    let id = null;
    return (...args) => { clearTimeout(id); id = setTimeout(() => fn(...args), ms); };
  },
};
