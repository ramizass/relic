// =====================================================================
// site.js — small helpers for the relic website (no libraries).
//   1. Respect "reduce motion": autoplaying videos stop and show their
//      controls, so the visitor can choose to play them.
//   2. Guide: highlight the section you are reading in the side nav.
// =====================================================================

(function () {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  function applyMotion() {
    for (const v of document.querySelectorAll('video[autoplay]')) {
      if (reduce.matches) { v.pause(); v.controls = true; }
      else if (v.paused) v.play().catch(() => {});
    }
  }
  applyMotion();
  reduce.addEventListener('change', applyMotion);

  const links = [...document.querySelectorAll('.side-nav a[href^="#"]')];
  if (links.length && 'IntersectionObserver' in window) {
    const byId = new Map(links.map((a) => [a.getAttribute('href').slice(1), a]));
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        links.forEach((a) => a.classList.remove('on'));
        const a = byId.get(e.target.id);
        if (a) a.classList.add('on');
      }
    }, { rootMargin: '-20% 0px -70% 0px' });
    for (const id of byId.keys()) {
      const s = document.getElementById(id);
      if (s) io.observe(s);
    }
  }
})();
