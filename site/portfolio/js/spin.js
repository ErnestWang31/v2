// Drag a floating model to look around it. A small XYZ triad, as in CAD, turns with it. Photos cannot be dragged, and nothing zooms.
export function spinner(sky) {
  const el = document.createElement('div'); el.className = 'spin'; el.tabIndex = 0; el.setAttribute('role', 'slider'); el.setAttribute('aria-label', 'Spin the model'); el.setAttribute('aria-valuemin', 0); el.setAttribute('aria-valuemax', 360);
  const triad = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); triad.setAttribute('class', 'triad'); triad.setAttribute('viewBox', '-50 -50 100 100'); triad.setAttribute('aria-hidden', 'true');
  const axes = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map((v, n) => { const g = document.createElementNS(triad.namespaceURI, 'g'); g.setAttribute('class', 'xyz'[n]); g.innerHTML = `<line/><text>${'XYZ'[n]}</text>`; triad.append(g); return { v, g, line: g.firstChild, text: g.lastChild }; });
  document.body.append(triad);
  document.body.append(el);
  let x = 0, y = 0, t = 0, v = 0, on = false, shown = false;
  const degrees = () => el.setAttribute('aria-valuenow', Math.round((((sky.yaw * 180) / Math.PI) % 360 + 360) % 360));
  el.addEventListener('pointerdown', (e) => { if (e.button) return; on = true; x = e.clientX; y = e.clientY; t = e.timeStamp; v = 0; el.setPointerCapture(e.pointerId); el.classList.add('held'); sky.grab(true); });
  el.addEventListener('pointermove', (e) => {
    if (!on) return; const d = (e.clientX - x) * 0.0085, dt = Math.max(1, e.timeStamp - t) / 1000; v = v * 0.6 + (d / dt) * 0.4;
    sky.turn(d, e.pointerType === 'mouse' ? (e.clientY - y) * 0.005 : 0); x = e.clientX; y = e.clientY; t = e.timeStamp;
  });
  const end = (e) => { if (!on) return; on = false; el.classList.remove('held'); sky.grab(false); sky.turn(0, 0, e.timeStamp - t < 60 ? v : 0); degrees(); };
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(n, end);
  el.addEventListener('keydown', (e) => { const d = { ArrowLeft: -0.2, ArrowRight: 0.2 }[e.key]; if (!d) return; e.preventDefault(); sky.turn(d); degrees(); });
  // each frame: over the model being shown, or away
  const draw = (q) => {
    for (const a of axes) { // the axis turned by the model's quaternion; the screen's y points down
      const [vx, vy, vz] = a.v, tx = 2 * (q.y * vz - q.z * vy), ty = 2 * (q.z * vx - q.x * vz), tz = 2 * (q.x * vy - q.y * vx), X = vx + q.w * tx + q.y * tz - q.z * ty, Y = vy + q.w * ty + q.z * tx - q.x * tz; a.z = vz + q.w * tz + q.x * ty - q.y * tx;
      a.line.setAttribute('x2', (X * 30).toFixed(2)); a.line.setAttribute('y2', (-Y * 30).toFixed(2)); a.text.setAttribute('x', (X * 40).toFixed(2)); a.text.setAttribute('y', (-Y * 40).toFixed(2)); a.g.style.opacity = (0.72 + 0.28 * a.z).toFixed(2);
    }
  };
  const small = matchMedia('(max-width: 899px)');
  return (w) => {
    const q = w && w.model && sky.pose; triad.classList.toggle('on', !!q); if (q) { draw(q); triad.style.transform = small.matches && w.rect ? `translate(0,${Math.round(w.rect.y + w.rect.h / 2 - innerHeight + 24)}px)` : ''; }
    const can = !!(w && w.model && w.rect && !w.scene && !(w.e > 0.02));
    if (can !== shown) { shown = can; el.classList.toggle('on', can); el.tabIndex = can ? 0 : -1; if (!can && on) end({ timeStamp: 0 }); }
    if (!can) return; const b = w.rect, h = b.h, k = Math.min(b.w, h * 1.15);
    el.style.width = `${k}px`; el.style.height = `${h}px`; el.style.transform = `translate(${(b.x - k / 2).toFixed(1)}px,${(b.y - h / 2).toFixed(1)}px)`;
  };
}
