// =====================================================================
// ui/help.js — the "?" help / about window and the small-screen notice.
// Open with the ? button or the ? key; close with ×, Esc or a click outside.
// =====================================================================

const Help = {
  el: null,

  html: `
    <div class="help-box">
      <button class="help-close" aria-label="Close">×</button>
      <h2>relic</h2>
      <p class="help-lead">Signal effects for artwork. Turn layered images into motion posters
      that behave like radio signals, then export PNG or MP4. Press ? any time for the shortcuts.</p>

      <h3>QUICK START</h3>
      <ol>
        <li><b>Import images or videos</b> (or drop them on the page). Each file becomes a layer on the left. Videos play without sound.</li>
        <li>Select a layer. In the <b>Layer</b> tab, click <b>Change</b> to pick its effect.</li>
        <li>Number fields work like Figma: <b>drag left or right</b> to change a value, or <b>click</b> to type it (Shift = faster, Alt = finer, ↑ / ↓ = one step).</li>
        <li>Switch on <b>modifiers</b> (ghosting, packet loss, line screen) for that layer if you like.</li>
        <li>Click empty canvas or the <b>Canvas</b> tab for size, palette, motion and overlays.</li>
        <li><b>Export</b> (top right) saves a PNG or a seamless MP4 loop.</li>
        <li><b>Save project</b> (project menu, Ctrl+S) keeps everything, images included, in one .relic.json file. Videos are not stored: import the same video again to reconnect it.</li>
      </ol>
      <div class="row" style="margin-top:12px"><button id="help-example" class="link">Open the example project</button></div>

      <h3>THE SIGNAL</h3>
      <p>Every effect follows one shared signal-to-noise ratio (SNR) that rises and falls once
      per loop. Low SNR: the image breaks into noise. High SNR: it comes back into focus.</p>

      <h3>WHY “RELIC”</h3>
      <p><b>Relic radiation</b> is the faint glow left over from the Big Bang, first found in 1964
      as stubborn noise in a radio antenna. Every image here is treated the same way: a signal
      that survives the noise, faint but still there.</p>

      <h3>PRIVACY</h3>
      <p>Your images are processed in your browser. They are never uploaded anywhere.</p>

      <p class="help-foot">made by @sankarawr · p5.js · WebCodecs</p>
    </div>`,

  open() {
    if (!this.el) {
      this.el = document.createElement('div');
      this.el.id = 'help';
      this.el.innerHTML = this.html;
      document.body.appendChild(this.el);
      this.el.addEventListener('pointerdown', (e) => { if (e.target === this.el) this.close(); });
      this.el.querySelector('.help-close').onclick = () => this.close();
      this.el.querySelector('#help-example').onclick = () => { this.close(); IO.openExample(); };
    }
    this.el.classList.add('show');
  },

  close() { if (this.el) this.el.classList.remove('show'); },
  isOpen() { return !!(this.el && this.el.classList.contains('show')); },
};

// relic needs a big screen (panels + canvas). On small screens, say so once.
function smallScreenNotice() {
  if (window.innerWidth >= 900) return;
  const n = document.createElement('div');
  n.id = 'small-screen';
  n.innerHTML = `<div><strong>relic works best on a computer.</strong><br>
    The editor needs a wide screen and a mouse.<br><br>
    <button>Continue anyway</button></div>`;
  n.querySelector('button').onclick = () => n.remove();
  document.body.appendChild(n);
}
