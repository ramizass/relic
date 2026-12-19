// =====================================================================
// ui/fields.js — Figma-style inspector controls.
//
//   panel     a section with a clear title row and a divider above it
//   field     compact number field: hover shows ↔, drag left/right to change
//             the value, click to type. Shift = 10× faster, Alt = 10× finer.
//             Arrow ↑/↓ while typing nudges by one step.
//   cell      a compact on/off switch that fits in the same 2-column grid
//   grid      a 2-column grid for fields and cells
//   schema    builds fields from an effect's params, in named groups,
//             with rarely used settings folded into "Advanced"
// =====================================================================

Object.assign(Controls, {
  // A section like Figma's "Position" / "Auto layout": title row + content
  // opts: { action: 'reset', actionTitle, onAction }
  panel(parent, title, opts = {}) {
    const s = this.el('section', 'sec');
    const h = this.el('div', 'sec-title');
    h.appendChild(this.el('span', '', title));
    if (opts.onAction) {
      const a = this.button(h, opts.action || 'Reset', opts.onAction, 'act');
      a.title = opts.actionTitle || 'Restore default values';
    }
    s.appendChild(h);
    parent.appendChild(s);
    return s;
  },

  grid(parent) {
    const g = this.el('div', 'grid2');
    parent.appendChild(g);
    return g;
  },

  subhead(parent, text) {
    parent.appendChild(this.el('div', 'subhead', text));
  },

  // spec: { label, short, min, max, step, heavy, unit, fmt, per }
  // per = value change per pixel of drag (default: the full range over ~300 px)
  // heavy → the change is applied when the drag ends (expensive rebuilds)
  field(parent, obj, key, spec, onChange) {
    const f = this.el('div', 'fld');
    f.title = `${spec.label} — drag ↔ to change, click to type`;
    const lab = this.el('span', 'fld-label', spec.short || spec.label.replace(/\s*\(.*?\)/g, ''));
    const inp = this.el('input', 'fld-input');
    inp.type = 'text';
    inp.inputMode = 'decimal';
    inp.readOnly = true;
    inp.tabIndex = -1;
    const bar = this.el('span', 'fld-bar');
    f.append(lab, inp, bar);
    parent.appendChild(f);

    const { min, max, step } = spec;
    const dec = this.decimals(step);
    const snap = (v) => Math.min(max, Math.max(min, Math.round(v / step) * step));
    // value box just wide enough for the longest value (keeps more room for the label)
    const widest = Math.max(...[min, max, min + step].map((v) => (spec.fmt ? spec.fmt(v) : v.toFixed(dec) + (spec.unit || '')).length));
    inp.style.width = (widest + 0.5) + 'ch';
    const show = () => {
      const v = +obj[key];
      inp.value = spec.fmt ? spec.fmt(v) : v.toFixed(dec) + (spec.unit || '');
      bar.style.width = Math.max(0, Math.min(1, (v - min) / (max - min))) * 100 + '%';
    };
    const set = (v, final) => {
      v = +snap(v).toFixed(dec);
      const changed = v !== +obj[key];
      obj[key] = v;
      show();
      if (onChange && (changed || final) && (!spec.heavy || final)) onChange();
    };
    const commitEvent = () => f.dispatchEvent(new Event('change', { bubbles: true }));   // → undo history
    show();

    // Drag to scrub (a short click without movement starts typing instead)
    let drag = null;
    f.addEventListener('pointerdown', (e) => {
      if (!inp.readOnly || e.button !== 0) return;
      e.preventDefault();
      drag = { x: e.clientX, v: +obj[key], moved: false };
      f.setPointerCapture(e.pointerId);
    });
    f.addEventListener('pointermove', (e) => {
      if (!drag) return;
      const dx = e.clientX - drag.x;
      if (!drag.moved && Math.abs(dx) < 3) return;
      if (!drag.moved) { drag.moved = true; document.body.classList.add('scrubbing'); f.classList.add('active'); }
      // full range ≈ 300 px of drag, unless the field sets its own speed (X / Y: 1 px per px)
      const per = (spec.per || (max - min) / 300) * (e.shiftKey ? 10 : e.altKey ? 0.1 : 1);
      set(drag.v + dx * per, false);
    });
    const end = (e) => {
      if (!drag) return;
      const moved = drag.moved;
      drag = null;
      document.body.classList.remove('scrubbing');
      f.classList.remove('active');
      if (f.hasPointerCapture(e.pointerId)) f.releasePointerCapture(e.pointerId);
      if (moved) { set(obj[key], true); commitEvent(); }
      else startTyping();
    };
    f.addEventListener('pointerup', end);
    f.addEventListener('pointercancel', end);

    // Typing
    function startTyping() {
      inp.readOnly = false;
      f.classList.add('editing');
      inp.value = (+obj[key]).toFixed(dec);
      inp.focus();
      inp.select();
    }
    let cancelled = false;
    const stopTyping = () => {
      if (inp.readOnly) return;
      if (!cancelled) {
        const v = parseFloat(inp.value.replace(',', '.'));
        if (!isNaN(v)) { set(v, true); commitEvent(); }
      }
      cancelled = false;
      inp.readOnly = true;
      f.classList.remove('editing');
      show();
    };
    inp.addEventListener('keydown', (e) => {
      e.stopPropagation();                       // don't trigger app shortcuts
      if (e.key === 'Enter') inp.blur();
      else if (e.key === 'Escape') { cancelled = true; inp.blur(); }
      else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        e.preventDefault();
        const d = (e.key === 'ArrowUp' ? 1 : -1) * step * (e.shiftKey ? 10 : 1);
        set((parseFloat(inp.value) || +obj[key]) + d, true);
        inp.value = (+obj[key]).toFixed(dec);
        inp.select();
      }
    });
    inp.addEventListener('blur', stopTyping);

    inp._show = show;
    return inp;
  },

  // Small on/off switch that fits a grid cell
  cell(parent, obj, key, label, onChange) {
    const row = this.el('label', 'fld cell');
    row.title = label;
    row.appendChild(this.el('span', 'fld-label', label));
    const inp = this.el('input');
    inp.type = 'checkbox';
    inp.checked = !!obj[key];
    inp.addEventListener('change', () => { obj[key] = inp.checked; if (onChange) onChange(); });
    row.append(inp, this.el('span', 'switch'));
    parent.appendChild(row);
    return inp;
  },

  // Build an effect's settings from its params schema.
  // groups: [['Group name', ['param', …]], …] — params not listed go into the
  // first group; a group named 'Advanced' is folded away (open state kept in `folds`).
  schema(parent, schema, obj, onChange, groups, folds, foldKey) {
    const keys = Object.keys(schema);
    if (!groups || !groups.length) groups = [['', keys]];
    const listed = new Set(groups.flatMap(([, ks]) => ks));
    const rest = keys.filter((k) => !listed.has(k));
    groups = groups.map(([n, ks], i) => [n, (i === 0 ? ks.concat(rest) : ks).filter((k) => schema[k])]);

    for (const [name, ks] of groups) {
      if (!ks.length) continue;
      let box = parent;
      if (name === 'Advanced') {
        const open = folds && folds.has(foldKey);
        const t = this.el('button', 'adv' + (open ? ' open' : ''));
        t.append(this.el('span', '', 'Advanced'), this.svg('<svg viewBox="0 0 16 16" class="chev"><path d="M6 4l4 4-4 4"/></svg>'));
        t.addEventListener('click', () => {
          if (folds.has(foldKey)) folds.delete(foldKey); else folds.add(foldKey);
          Inspector.render();
        });
        parent.appendChild(t);
        if (!open) continue;
      } else if (name) this.subhead(parent, name);
      let grid = null;
      for (const k of ks) {
        const s = schema[k];
        if (!s.type || s.type === 'range') {
          if (!grid) grid = this.grid(box);
          this.field(grid, obj, k, s, onChange);
        } else if (s.type === 'check') {
          if (!grid) grid = this.grid(box);
          this.cell(grid, obj, k, s.label, onChange);
        } else {
          grid = null;
          if (s.type === 'select') this.select(box, obj, k, s.label, s.options, onChange);
          else if (s.type === 'color') this.color(box, obj, k, s.label, () => { if (onChange) onChange(); History.commitSoon(); });
        }
      }
    }
  },
});
