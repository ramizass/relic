# relic — signal effects for artwork (v2.0)

[![CI](https://github.com/ramizass/relic/actions/workflows/ci.yml/badge.svg)](https://github.com/ramizass/relic/actions/workflows/ci.yml)
[![Weekly security scan](https://github.com/ramizass/relic/actions/workflows/scan.yml/badge.svg)](https://github.com/ramizass/relic/actions/workflows/scan.yml)
[![Uptime check](https://github.com/ramizass/relic/actions/workflows/uptime.yml/badge.svg)](https://github.com/ramizass/relic/actions/workflows/uptime.yml)

![relic screenshot](docs/screenshot.jpg)

🌐 **Live:** https://relic.userelic.workers.dev · editor at [/app/](https://relic.userelic.workers.dev/app/) · [status](https://stats.uptimerobot.com/Wlnfg0mFfk)

▶ [Watch the demo](docs/relic-demo.mp4)

🐳 Run it with Docker: `docker run -d -p 8080:80 ghcr.io/ramizass/relic:latest` → http://localhost:8080

📒 [Build log](docs/build-log/README.md) — how relic was built, step by step and command by command

relic turns layered artwork into signal-driven motion posters, using ideas from
telecommunications: SNR, SSTV, radar phosphor, spectrum waterfalls, QAM, multipath.

**The name.** *Relic radiation* is the faint glow left over from the Big Bang, first
found in 1964 as stubborn noise in a Bell Labs radio antenna. Every image in relic is
treated the same way: a signal that survives the noise, faint but still there.

Import images or videos, give each layer its own effect, export PNG or MP4. No coding needed.

## How to run (Windows + VS Code)

1. VS Code → **File → Open Folder** → select the `relic` folder.
2. Right-click `index.html` → **Open with Live Server** (extension by Ritwick Dey).
   This opens the website; the editor is at `/app/` (click **Open relic**).
3. Use **Chrome or Edge** (needed for MP4 export).

> Don't double-click `index.html` (a `file://` address): the browser blocks reading
> image pixels from local files and the effects won't work.

## The interface

```
┌ relic / project ▾ ─────────────── ↶ ↷ ───────────────── ?  Export ┐
│ Layers        │                                     │ [Layer|Canvas] │
│ ▸ entity      │            the poster               │  settings for  │
│ ▸ hill        │                                     │  what you have │
│ ▸ soldiers    │     ( ❚❚  2.4 / 8.0 s  ~~~  SNR )    │  selected      │
└───────────────┴─────────────────────────────────────┴────────────────┘
```

- **Left — Layers.** Each imported image is a layer. Top of the list = front of the poster.
- **Middle — the poster**, with the playback bar (pause, time, signal curve — click it to jump).
- **Right — the inspector**, with two tabs that always tell you what you are editing:
  - **Layer**: the selected layer — its effect, modifiers, transform and appearance.
  - **Canvas**: settings for every layer — format, palette, motion and overlays.
    Clicking empty canvas also opens this tab.
- **Pop-ups** open only for one-off choices: the effect picker, the palette, export,
  the project menu and the shortcuts. Esc or a click outside closes them.

## Workflow

1. **Import** — click *Import images* (or *+ Import*), or drop PNG / JPG files anywhere.
   Transparent PNGs work best (one element per file).
2. **Arrange** — in the layer list: drag to reorder, click the eye to hide, hover a row for
   duplicate / delete, double-click to rename, right-click for all actions.
   On the poster, click a layer to select it and drag to move it.
3. **Choose an effect** — Layer tab → **Change**. Every effect has a small picture and one
   sentence; hover a tile to preview it on the poster, click to apply.
   - *Plain*: the image as is.
   - *Particles*: the layer becomes a particle signal that breaks up and resolves.
   - *SSTV*: received line by line, like Slow-Scan TV over radio; sync jitter and slant at low SNR.
   - *Waterfall*: hidden in a radio spectrum display; the noise floor streams downward.
   - *ASCII*: characters by brightness or as a data stream (Hex, Binary, Morse, Telemetry).
   - *Constellation*: a grid of QAM symbol dots; low SNR scatters noisy symbols.
   - *Quantize*: fewer bits = fewer tones, with dithering; bit depth follows the SNR.
   - *Radar*: a rotating beam lights the layer, which fades behind it like radar phosphor.
4. **Tune it** — the effect's settings sit right under the effect card. Drag a slider or click
   its number to type an exact value. **Modifiers** stack on top:
   - *Multipath ghosting*: faint delayed copies, stronger at low SNR.
   - *Packet loss*: missing, smeared or misplaced blocks, in bursts, only when the SNR drops.
   *Transform* (position, scale, fit) and *Appearance* (opacity, brightness, blend,
   map to palette, invert, black → transparent) fold open below.
5. **Canvas settings** — Canvas tab:
   - *Format*: 4:5, 1:1, 9:16, 16:9; background = palette shadow, custom colour or transparent.
   - *Palette*: presets or your own four colours (shadow → mid → high → peak).
   - *Motion*: presets (Low motion, Balanced, Experimental), loop length and the SNR range
     every effect follows.
   - *Overlays*: Halo (antenna pattern), Interference / moiré and Grain.
6. **Export** (top right, or E) — PNG of the current frame, or a seamless MP4 (1–3 loops),
   at 1× or 2× size. Rendered in the browser; your images are never uploaded.
7. **Save project** — project menu (click the project name) or Ctrl+S. Downloads a
   `.relic.json` file with all settings *and* the images. Open it from the same menu,
   with Ctrl+O, or by dropping it onto the page.

## Demo

`projects/divine-interference.relic.json` rebuilds DIVINE INTERFERENCE. Open it from the
empty canvas (*open the example project*) or the project menu. Projects from earlier
versions (releak, afterglow, tech-des) open normally.

## Tips

- **Undo / redo**: ↶ ↷ in the top bar, or Ctrl+Z / Ctrl+Shift+Z (Ctrl+Y).
- **reset** next to a section title restores its default values.
- **Project menu → View**: *Fast preview* renders the preview at half resolution on slow
  laptops (exports are always full quality); *Show selection box* hides the red frame.
- The top bar shows *unsaved changes*, and the tab warns you before closing.

## Keyboard

| Key | Action |
|---|---|
| Space | pause / play |
| ← / → | step one frame (while paused) |
| Ctrl + Z | undo |
| Ctrl + Shift + Z / Ctrl + Y | redo |
| Ctrl + D | duplicate layer |
| Del | delete layer |
| H | hide / show layer |
| Ctrl + S / Ctrl + O | save / open project |
| E | export |
| ? | shortcuts |
| Esc | close a pop-up |

## File structure

```
index.html              website: Welcome page
gallery/ guide/ about/  website: the other pages (index.html in each)
site/                   website styling (site.css), script (site.js), images and videos
favicon.svg             the relic mark, used as the browser icon
app/index.html          the editor: page layout
css/app.css             the editor: styling
js/video.js             video layers (picture only, no sound)
fonts/                  Instrument Sans, Space Grotesk, IBM Plex Mono, Barlow Condensed, Instrument Serif (OFL)
js/state.js             the project data (canvas, palette, signal, layers)
js/color.js             palette ramp + layer tinting
js/layers.js            create / move / fit layers
js/renderer.js          draws one frame (same code for preview and export)
js/effects/registry.js  where effects register; shared SNR signal
js/effects/plain.js     render mode: Plain
js/effects/particles.js render mode: Particles / SNR
js/effects/sstv.js      render mode: SSTV scan
js/effects/waterfall.js render mode: Waterfall
js/effects/ascii.js     render mode: ASCII / teletype
js/effects/constellation.js  render mode: Constellation (QAM)
js/effects/quantize.js  render mode: Quantization (ADC)
js/effects/radar.js     render mode: Radar sweep (PPI)
js/effects/track.js     render mode: Target track
js/effects/blocks.js    render mode: Resource blocks
js/effects/linescreen.js modifier: Line screen
js/effects/halftone.js  render mode: Halftone print
js/effects/duotone.js   render mode: Duotone
js/effects/zoom.js      modifier: Slow zoom
js/effects/vhs.js       modifier: VHS
js/text.js              text layers
js/effects/packetloss.js modifier: Packet loss
js/effects/interference.js overlay: Interference / moiré
js/effects/ghosting.js  modifier: Multipath ghosting
js/effects/halo.js      overlay: Halo
js/effects/grain.js     overlay: Grain
js/io.js                import images, save / open projects
js/export.js            PNG + MP4 export
js/ui/controls.js       slider / toggle / select / colour helpers
js/ui/thumbs.js         effect names, descriptions and small pictures
js/ui/popovers.js       effect picker, palette, export dialog, menus
js/ui/panels.js         layer list and inspector (Layer / Canvas tabs)
js/history.js           undo / redo
js/ui/help.js           help window, small-screen notice
js/splash.js            opening screen
js/main.js              app start, mouse, keyboard, drag & drop
libs/                   p5.js 1.11.13, mp4-muxer 5.2.2 (MIT)
docs/                   screenshot and demo video
projects/               example projects
```

Adding an effect = one new file in `js/effects/` that calls `Effects.registerMode(...)`,
`Effects.registerModifier(...)` or `Effects.registerOverlay(...)` with a params list; the panel builds its sliders automatically. Add a name, a one-line description and a
small picture for it in `js/ui/thumbs.js`.

## Effects overview

| Kind | Effects |
|---|---|
| Effects (one per layer) | Plain, Particles, SSTV, Waterfall, ASCII, Constellation (QAM), Quantize (ADC), Radar (PPI) |
| Modifiers (stackable per layer) | Multipath ghosting, Packet loss |
| Overlays (global) | Halo, Interference / moiré, Grain |

## Known limits

- Particles always use the palette colors (even when *Map to palette* is off).
- Very large images (above ~4000 px) make sampling and tinting slower.
- Many heavy effects at once can slow the preview; exports stay smooth.
