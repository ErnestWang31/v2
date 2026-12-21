// The model on a minimal page: one object, in the portfolio's sky.
const show = document.querySelector('.show'), root = document.documentElement, still = matchMedia('(prefers-reduced-motion: reduce)').matches;
if (root.classList.contains('gl') && matchMedia('(min-width: 900px)').matches) { // phones show photos instead
  try {
    const [{ createSky }, { spinner }] = await Promise.all([import('../portfolio/js/sky3d.js'), import('../portfolio/js/spin.js')]);
    const c = document.createElement('canvas'), d = show.dataset;
    c.id = 'air'; c.setAttribute('aria-hidden', 'true'); document.querySelector('.sky').after(c);
    const image = d.image && new URL(d.image, document.baseURI).href, key = d.model || image;
    const want = () => { const b = show.getBoundingClientRect(); return { key, model: d.model, image, w: +d.w, h: +d.h, clear: true, e: 0, stage: 0, dir: 1, rect: { x: b.left + b.width / 2, y: b.top + b.height / 2, w: b.width, h: b.height }, onLoad: (p) => p === 1 && root.classList.add('live') }; };
    let spin = () => {}; const sky = await createSky(c, { want, still, onFrame: (f) => spin(f && f.k > 0.5 ? want() : null) }); spin = spinner(sky); sky.start();
    addEventListener('resize', () => sky.resize()); addEventListener('sky-lost', () => { root.classList.remove('live'); c.remove(); });
    document.addEventListener('visibilitychange', () => (document.hidden ? sky.stop() : sky.start()));
  } catch { root.classList.remove('live'); }
}
