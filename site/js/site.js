// The page works without this file. It adds: what floats in the sky, part names on the open models,
// and moving between pages without letting go of the model.
const root = document.documentElement, $ = (s, e = document) => e.querySelector(s), $$ = (s, e = document) => [...e.querySelectorAll(s)];
const still = matchMedia('(prefers-reduced-motion: reduce)'), wide = matchMedia('(min-width: 900px)');
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, t) => a + (b - a) * t, smooth = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
const MOVES = { path: 460, turn: 400, ray: 440, signal: 480, pose: 480, none: 340 };
const SIDES = new Set(['bike-computer', 'bike-computer-pcb', 'travel-camera', 'sg4-pcb', 'arm']); // names stand left and right of these, above and below the rest
const KIND = { 'bike-computer': 'turn', 'bike-computer-pcb': 'none', 'travel-camera': 'ray', 'sg4-pcb': 'signal', arm: 'pose' };
let sky = null, dom = null, page = null, dir = 1, lastY = scrollY;
root.classList.toggle('still', still.matches);

// ---------- what an element asks to have floating
const spec = (el) => el && { key: el.dataset.key, model: el.dataset.model, image: el.dataset.image && new URL(el.dataset.image, document.baseURI).href, video: el.dataset.video && new URL(el.dataset.video, document.baseURI).href, w: +el.dataset.w, h: +el.dataset.h, clear: 'clear' in el.dataset, cutout: el.dataset.cutout && new URL(el.dataset.cutout, document.baseURI).href };
const rectOf = (b, pad = 0) => ({ x: b.left + b.width / 2, y: b.top + b.height / 2, w: b.width * (1 - pad), h: b.height * (1 - pad) });
const VH = () => document.documentElement.clientHeight;

// ---------- scroll position inside an open model -> how far open, which explanation, how turned
function choreography(kind, s) {
  const o = { e: 0, show: 0, roll: 0, face: 0 }, r = (a, b) => clamp((s - a) / (b - a));
  if (kind === 'path') { o.e = r(0.03, 0.36) - r(0.8, 0.985); o.show = r(0.42, 0.78); }
  else if (kind === 'ray') { o.e = r(0.03, 0.4) - r(0.74, 0.985); o.show = r(0.45, 0.76); }
  else if (kind === 'turn') { o.roll = (-Math.PI / 2) * (smooth(r(0, 0.13)) - smooth(r(0.86, 0.99))); o.e = r(0.11, 0.48) - r(0.6, 0.9); }
  else if (kind === 'signal') { o.e = r(0.02, 0.26) - r(0.34, 0.58); o.face = r(0.5, 0.62) - r(0.96, 1); o.show = r(0.58, 1); if (o.show >= 1) o.show = 0.9999; }
  else if (kind === 'pose') { o.show = r(0, 0.3); if (o.show >= 1) o.show = 0; o.e = r(0.28, 0.6) - r(0.74, 0.985); }
  else o.e = r(0.03, 0.46) - r(0.6, 0.97);
  o.e = clamp(o.e); return o;
}

// ---------- one mounted page
class Page {
  constructor() {
    this.kind = document.body.dataset.kind; this.main = $('main'); this.off = new AbortController();
    this.rows = $$('.projects a[data-key]'); this.extras = $$('.group h2, .group .note, .subs'); this.region = $('.work>.region, .six .region'); this.hover = null; this.focusRow = null; this.active = null;
    this.stages = $$('.stage').map((el) => { const id = el.dataset.stage, kind = KIND[id] || 'path'; el.style.setProperty('--long', `${MOVES[kind]}vh`); return new Stage(el, id, kind); });
    this.six = $('.six'); this.head = $('.head'); this.slot = $('.slot'); this.around = $('.around'); this.next = $('.around .next'); this.back = $('.back'); this.ride = $('.ride'); this.elsewhere = $('.elsewhere');
    const on = (t, e, f, o = {}) => t.addEventListener(e, f, { signal: this.off.signal, ...o });
    for (const a of this.rows) {
      on(a, 'pointerenter', (e) => { if (e.pointerType === 'mouse') this.hover = a; }); on(a, 'pointerleave', () => { if (this.hover === a) this.hover = null; });
      on(a, 'focus', () => { if (a.matches(':focus-visible')) this.focusRow = a; }); on(a, 'blur', () => { if (this.focusRow === a) this.focusRow = null; });
    }
    // reduced motion: two steps instead of a long scroll
    for (const s of this.stages) $$('.steps button', s.el).forEach((b, i, all) => on(b, 'click', () => { s.open = i; all.forEach((x, j) => x.setAttribute('aria-pressed', j === i)); wake(); }));
    this.videos = $$('.shelf video');
    if (!still.matches && this.videos.length) { this.watch = new IntersectionObserver((es) => { for (const e of es) e.target.seen = e.intersectionRatio; const best = this.videos.filter((v) => v.seen > 0.6).sort((a, b) => b.seen - a.seen)[0]; for (const v of this.videos) if (v === best) { if (!v.touched) v.play().catch(() => {}); } else if (!v.paused) { v.auto = true; v.pause(); } }, { threshold: [0, 0.6, 0.9, 1] }); this.videos.forEach((v) => { this.watch.observe(v); on(v, 'pause', () => { if (!v.auto) v.touched = true; v.auto = false; }); }); }
    for (const v of this.videos) { v.controls = false; v.tabIndex = 0; for (const t of ['pointerenter', 'focus', 'touchstart']) on(v, t, () => (v.controls = true), { passive: true }); for (const t of ['pointerleave', 'blur']) on(v, t, (e) => { if (e.pointerType !== 'touch' && document.activeElement !== v) v.controls = false; }); if (still.matches) v.controls = true; }
    if (this.ride && still.matches) this.ride.classList.add('drawn');
    this.measure();
  }
  measure() {
    const y = scrollY; this.vh = VH(); this.max = Math.max(1, root.scrollHeight - this.vh);
    const at = (el) => { const b = el.getBoundingClientRect(); return { top: b.top + y, h: b.height, mid: b.top + y + b.height / 2 }; };
    this.rowAt = this.rows.map(at); this.extraAt = this.extras.map(at); for (const s of this.stages) { Object.assign(s, at(s.el)); s.stale = true; }
    if (this.six) this.sixAt = at(this.six); if (this.around) this.aroundAt = at(this.around);
    if (this.slot) { const b = this.slot.getBoundingClientRect(); this.slotAt = { x: b.left + b.width / 2, y: b.top + y + b.height / 2, w: b.width, h: b.height }; }
  }
  // the row that scrolling has reached; the marker runs from the first row to the last
  byScroll(y) {
    const n = this.rowAt.length, p = this.max < 60 ? 0 : clamp(y / (this.max * 0.8)); if (this.max >= 60 && y > this.max * 0.86) return null;
    const m = mix(this.rowAt[0].mid, this.rowAt[n - 1].mid, p); let best = 0; this.rowAt.forEach((r, i) => { if (Math.abs(r.mid - m) < Math.abs(this.rowAt[best].mid - m)) best = i; }); return this.rows[best];
  }
  setActive(a) {
    if (a === this.active) return; const i = this.rows.indexOf(a), j = this.rows.indexOf(this.active); if (a && this.active) dir = i > j ? 1 : -1; else if (!a) dir = 1; else dir = -1;
    if (this.active) this.active.parentElement.classList.remove('on'); this.active = a; if (a) a.parentElement.classList.add('on');
  }
  want(y) {
    if (this.kind === 'home') {
      const a = this.focusRow || (this.hover && wide.matches ? this.hover : null) || this.byScroll(y); this.setActive(a);
      this.ride.classList.toggle('drawn', still.matches || !a || (!wide.matches ? this.ride.getBoundingClientRect().top < this.vh * 0.8 : this.max < 60));
      if (!a) return null; const r = this.region.getBoundingClientRect(); const s = spec(a); s.rect = rectOf(r, wide.matches ? 0.04 : 0.02); if (!wide.matches) { s.rect.h *= 0.94; } s.dir = dir; s.row = a; return s;
    }
    const vh = this.vh, tall = innerWidth < innerHeight * 0.86, view = { x: innerWidth / 2, y: vh / 2, w: innerWidth, h: vh, inW: tall ? innerWidth * 0.44 : innerWidth * 0.8, inH: tall ? vh * 0.74 : vh * 0.46 };
    if (this.around && y + vh * 0.5 > this.aroundAt.top) { const s = spec(this.next); const b = this.around.querySelector('.region').getBoundingClientRect(); s.rect = rectOf(b, 0.06); s.dir = 1; return s; }
    const first = this.stages[0] || (this.six && { ...this.sixAt, el: this.six });
    // each open model in turn
    for (let i = this.stages.length - 1; i >= 0; i--) {
      const g = this.stages[i], enter = (y - (g.top - vh)) / vh; if (enter <= (i ? 0.45 : 0)) continue;
      const leave = y - (g.top + g.h - vh); if (leave > vh * (still.matches ? 0.8 : 0.16)) { g.on = false; return null; }
      const s = { key: g.id, model: g.id, cutout: g.cutout, dir: i ? 1 : dir }, u = i ? 1 : smooth(enter), h = this.headRect(y);
      s.rect = { x: mix(h.x, view.x, u), y: mix(h.y, view.y, u) - Math.max(0, leave), w: mix(h.w, view.w, u), h: mix(h.h, view.h, u) }; s.stage = u; s.scene = g; if (SIDES.has(g.id)) { view.inW = innerWidth * (tall ? 0.84 : 0.52); view.inH = vh * (tall ? 0.46 : g.id === 'arm' ? 0.8 : 0.66); } s.rect.inW = view.inW; s.rect.inH = view.inH; s.view = view;
      if (still.matches) s.e = g.open ? 1 : 0; else Object.assign(s, choreography(g.kind, clamp((y - g.top) / (g.h - vh))));
      return s;
    }
    if (this.six) {
      const g = this.sixAt, into = (y - (g.top - vh)) / vh;
      if (into > 0.5) {
        const p = clamp((y - g.top) / (g.h - vh)), n = this.rows.length; let i = Math.min(n - 1, Math.floor(p * n)), q = p * n - i; const forced = this.focusRow || (still.matches ? this.hover || this.rows[this.pick || 0] : this.hover);
        if (forced) { i = this.rows.indexOf(forced); q = 0; } this.setActive(this.rows[i]); if (still.matches && forced) this.pick = i;
        if (y > g.top + g.h - vh * 0.75) { this.setActive(null); return null; }
        const s = spec(this.rows[i]); s.rect = rectOf(this.region.getBoundingClientRect(), 0.02); s.rect.inW = s.rect.w * 0.96; s.rect.inH = s.rect.h * 0.7; s.dir = dir; s.row = this.rows[i]; if (!s.model) return s;
        const open = still.matches ? 0 : smooth(clamp((q - 0.1) / 0.32)) - smooth(clamp((q - 0.62) / 0.3)); s.e = open; s.stage = smooth(clamp(open * 3)); return s;
      }
      this.setActive(null);
    }
    if (!this.slot || y > (first ? first.top : this.slotAt.y + this.slotAt.h * 0.35)) return null;
    const s = spec(this.slot); s.rect = this.headRect(y, !first); s.dir = dir; return s;
  }
  // the model in the opening view stays put while the page starts to move, once it is fully in view
  headRect(y, free) { const a = this.slotAt, pin = Math.min(a.y, this.vh * 0.54); return { x: a.x, y: free ? a.y - y : Math.max(a.y - y, pin), w: a.w * (wide.matches ? 1.14 : 0.9), h: a.h * (wide.matches ? 1 : 0.94) }; }
  after(y, dt) {
    if (this.kind === 'home' && !wide.matches && root.classList.contains('gl')) { const b = this.region.getBoundingClientRect(), from = b.bottom - 34; this.there = clamp((this.there || 0) + (this.active ? 1 : -1) * (dt || 0.02) * 3); if (b.top <= 1) { this.faded = true; [...this.rows, ...this.extras].forEach((a, i) => { const r = (this.rowAt[i] || this.extraAt[i - this.rows.length]).mid - y; const o = r > from + 60 ? 1 : mix(1, clamp((r - from) / 60), smooth(this.there)); a.style.opacity = o === 1 ? '' : o.toFixed(3); a.style.pointerEvents = o < 0.35 ? 'none' : ''; }); } else if (this.faded) { this.faded = false; [...this.rows, ...this.extras].forEach((a) => (a.style.opacity = a.style.pointerEvents = '')); } }
  }
  unmount() { this.off.abort(); if (this.watch) this.watch.disconnect(); }
}

// ---------- one open model: its part names and their thin lines
class Stage {
  constructor(el, id, kind) {
    this.el = el; this.id = id; this.kind = kind; this.open = 0; this.cutout = el.dataset.cutout && new URL(el.dataset.cutout, document.baseURI).href; this.pin = $('.pin', el); this.stale = true; el.classList.toggle('lanes', SIDES.has(id));
    this.labels = $$('.parts li', el).filter((li) => wide.matches || !('minor' in li.dataset)).map((li) => ({ li, part: li.dataset.part, leg: li.dataset.leg, o: 0 }));
    if (!root.classList.contains('gl')) return;
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.setAttribute('class', 'leaders'); svg.setAttribute('aria-hidden', 'true'); for (const l of this.labels) { l.line = document.createElementNS(svg.namespaceURI, 'line'); svg.append(l.line); } $('.parts', el).before(svg);
    let x = 0; const p = this.pin;
    p.addEventListener('pointerdown', (e) => { if (!sky || e.button || e.target.closest('button')) return; x = e.clientX; this.held = true; p.classList.add('held'); if (e.pointerType === 'mouse') p.setPointerCapture(e.pointerId); sky.grab(true); });
    p.addEventListener('pointermove', (e) => { if (!this.held) return; sky.turn((e.clientX - x) * 0.006); x = e.clientX; });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) p.addEventListener(t, () => { if (this.held) { this.held = false; p.classList.remove('held'); sky.grab(false); } });
  }
  // Names keep a fixed place beside the open model, so they never jump or cross while parts move.
  layout(f, legs) {
    const W = innerWidth, H = this.pin.clientHeight, tall = W < H * 0.86, edge = tall ? 14 : 30, L = [];
    for (const l of this.labels) { l.lost = false; const a = l.part ? sky.where(f, l.part) : sky.leg(f, +l.leg); if (!a) { l.lost = true; continue; } l.w = l.li.offsetWidth; l.h = l.li.offsetHeight; l.ax = a.x; l.ay = a.y; L.push(l); }
    const width = (r) => r.reduce((s, l) => s + l.w + 18, 0);
    const place = (list) => {
      if (!list.length) return; const b = f.edge = this.bounds(f);
      if (!tall && SIDES.has(this.id)) {
        list.sort((a, c) => a.ax - c.ax); let half = Math.ceil(list.length / 2), wide = -1; for (let i = Math.max(1, half - 1); i <= Math.min(list.length - 1, half + 1); i++) { const g = list[i].ax - list[i - 1].ax; if (g > wide) { wide = g; half = i; } } const cols = [list.slice(0, half), list.slice(half)], off = Math.max(46, W * 0.045);
        cols.forEach((c, k) => { c.sort((a, d) => a.ay - d.ay); for (const l of c) { l.x = k ? Math.min(b.right + off, W - edge - l.w) : Math.max(edge, b.left - off - l.w); l.y = l.ay - l.h / 2; l.align = k ? 'left' : 'right'; l.side = true; } spread(c, 'y', 'h', 22, 84, H - 70); });
      } else if (tall && !SIDES.has(this.id)) {
        list.sort((a, b) => a.ay - b.ay); const top = 74, bottom = H - 40; let side = 0; const cols = [[], []];
        for (const l of list) { const s = Math.abs(l.ax - W / 2) > W * 0.12 ? (l.ax < W / 2 ? 0 : 1) : side; const c = cols[s].length > cols[1 - s].length + 1 ? 1 - s : s; cols[c].push(l); side = 1 - c; }
        cols.forEach((c, k) => { for (const l of c) { l.x = k ? W - edge - l.w : edge; l.y = l.ay - l.h / 2; l.align = k ? 'right' : 'left'; l.side = true; } spread(c, 'y', 'h', 9, top, bottom); });
      } else {
        if (!tall) for (const l of list.filter((x) => 'minor' in x.li.dataset)) if (list.reduce((s, x) => s + x.w + 30, 0) > W * 1.75) { list.splice(list.indexOf(l), 1); l.lost = true; }
        list.sort((a, b) => a.ax - b.ax); let lo = 1e9, hi = -1e9; for (const l of list) { lo = Math.min(lo, l.ay); hi = Math.max(hi, l.ay); }
        const ext = b, need = list.reduce((s, l) => s + l.w + 26, 0), lanes = clamp(tall ? Math.ceil(need / (W * 0.8)) : need < W * 0.45 ? 1 : 2, 1, 8), order = [...Array(lanes).keys()], row = tall ? 32 : 46;
        const ys = order.map((i) => (i % 2 ? ext.bottom + (tall ? 26 : 34) + (i >> 1) * row : ext.top - (tall ? 46 : 58) - (i >> 1) * row)).map((y) => clamp(y, 70, H - 62)), rows = order.map(() => []);
        const fill = (names, mine) => names.forEach((l) => { let k = mine[0]; mine.forEach((i) => { if (width(rows[i]) < width(rows[k]) - 1) k = i; }); rows[k].push(l); });
        if (tall && lanes > 1) { // on a phone each name goes to the side its part is on
          const byY = [...list].sort((a, b) => a.ay - b.ay), up = [], sum = need * Math.ceil(lanes / 2) / lanes; let s = 0; for (const l of byY) { if (s + l.w * 0.5 > sum) break; s += l.w + 26; up.push(l); }
          rows.length = 0; ys.length = 0; order.length = 0; const room = W - 2 * edge;
          [up, list.filter((l) => !up.includes(l))].forEach((names, down) => { // widest first; a new lane when a name no longer fits
            const mine = []; for (const l of [...names].sort((a, b) => b.w - a.w)) { let r = mine.filter((r) => width(r) + l.w <= room).sort((a, b) => width(a) - width(b))[0]; if (!r) mine.push((r = [])); r.push(l); }
            const first = down ? Math.min(ext.bottom + 26, H - 62 - (mine.length - 1) * row) : Math.max(ext.top - 46, 70 + (mine.length - 1) * row);
            mine.forEach((r, k) => { r.sort((a, b) => a.ax - b.ax); order.push(rows.length); rows.push(r); ys.push(down ? first + k * row : first - k * row); });
          });
        } else if (lanes === 2) { // a part hanging far above or below the rest is named on that side
          const mean = list.reduce((s, l) => s + l.ay, 0) / list.length; for (const l of list) { const d = (l.ay - mean) / H; fill([l], d > 0.13 ? [1] : d < -0.13 ? [0] : order); }
        } else fill(list, order);
         rows.forEach((r, k) => { for (const l of r) { l.x = l.ax - l.w / 2; l.y = ys[order[k]]; l.align = 'left'; } spread(r, 'x', 'w', tall ? 18 : 30, edge, W - edge); });
      }
      for (const l of list) { l.dx = l.x - l.ax; l.li.style.textAlign = l.align; }
    };
    place(L.filter((l) => (legs ? l.leg : l.part)));
  }
  draw(f, w, dt) {
    const e = f ? f.e : 0, mine = f && w && w.scene === this, quiet = sky.turned > 0.06 || !mine;
    if (mine && this.stale) { const at = { ...w, rect: w.view, stage: 1, show: 0, roll: this.kind === 'turn' ? -Math.PI / 2 : 0, face: 0 }; sky.rest(f, { ...at, e: 1 }, (g) => this.layout(g)); if (this.kind === 'signal') sky.rest(f, { ...at, e: 0, face: 1, show: 0.5 }, (g) => this.layout(g, true)); this.stale = false; }
    const k1 = 1 - Math.exp(-dt / 0.16), inPath = f && f.show > 0 && f.show < 1 && this.kind === 'path', signal = this.kind === 'signal' && f && f.show > 0;
    for (const l of this.labels) {
      if (l.lost) continue; const a = f && (l.part ? sky.where(f, l.part) : sky.leg(f, +l.leg)); let t = 0;
      if (a && !quiet && l.x !== undefined) {
        if (l.leg) { const n = sky.leg(f, +l.leg + 1); t = signal ? smooth(a.out * 4) * (n ? 1 - 0 * n.out : 1) * smooth((1 - f.show) * 12) : 0; }
        else if (signal) t = 0; else { t = smooth((a.out - 0.8) / 0.18) * smooth((e - 0.42) / 0.3); if (this.kind === 'ray' && f.show > 0 && !['lens', 'camera_module'].includes(l.part)) t *= 1 - smooth(f.show * 7) * smooth((1 - f.show) * 7); if (inPath) t *= mix(1, a.lit, smooth(f.show * 9) * smooth((1 - f.show) * 9)); }
      }
      l.o += (t - l.o) * (still.matches ? 1 : k1); if (l.o < 0.004) l.o = 0;
      if (l.o === 0 && l.was === 0) continue; l.was = l.o;
      l.li.style.opacity = l.o.toFixed(3); l.line.style.opacity = (l.o * 0.5).toFixed(3);
      if (a && l.x !== undefined) {
        l.li.style.transform = `translate(${l.x.toFixed(1)}px,${l.y.toFixed(1)}px)`; const top = this.pin.getBoundingClientRect().top; let ax = a.x, ay = a.y - top, x, y; const side = l.side, fromLeft = l.x + l.w / 2 < a.x;
        if (a.rim) { if (side) ax = mix(a.x, fromLeft ? a.rim.l : a.rim.r, 0.62); else ay = mix(a.y, l.y + l.h / 2 < a.y - top ? a.rim.t : a.rim.b, 0.72) - top; }
        if (side) { x = fromLeft ? l.x + l.w + 7 : l.x - 7; y = l.y + l.h / 2; } else { x = clamp(ax, l.x + 6, l.x + l.w - 6); y = ay > l.y ? l.y + l.h + 3 : l.y - 4; }
        l.line.setAttribute('x1', x); l.line.setAttribute('y1', y); l.line.setAttribute('x2', mix(x, ax, 0.96)); l.line.setAttribute('y2', mix(y, ay, 0.96)); this.gaps(l, x, y, mix(x, ax, 0.96), mix(y, ay, 0.96));
      }
    }
  }
  // a line breaks where it passes behind another name
  gaps(l, x1, y1, x2, y2) {
    const L = Math.hypot(x2 - x1, y2 - y1) || 1, cut = [];
    for (const o of this.labels) { if (o === l || o.x === undefined || o.o < 0.02) continue; let a = 0, b = 1; const side = (p, d, lo, hi) => { if (Math.abs(d) < 1e-6) { if (p < lo || p > hi) b = -1; return; } let u = (lo - p) / d, v = (hi - p) / d; if (u > v) [u, v] = [v, u]; a = Math.max(a, u); b = Math.min(b, v); }; side(x1, x2 - x1, o.x - 4, o.x + o.w + 4); side(y1, y2 - y1, o.y - 3, o.y + o.h + 3); if (b > a) cut.push([a * L, b * L]); }
    if (!cut.length) { if (l.cut) { l.line.removeAttribute('stroke-dasharray'); l.cut = false; } return; }
    cut.sort((a, b) => a[0] - b[0]); let at = 0; const d = []; for (const [a, b] of cut) { if (b <= at) continue; d.push(Math.max(0, a - at).toFixed(1), (b - Math.max(a, at)).toFixed(1)); at = b; } d.push((L + 10).toFixed(1), '0'); l.line.setAttribute('stroke-dasharray', d.join(' ')); l.cut = true;
  }
  bounds(f) { const o = f.c.obj, x = o.extent(o.group.quaternion), c = VH() / 2; return { top: c - f.my - ((x[3] - x[2]) / 2) * f.s, bottom: c - f.my + ((x[3] - x[2]) / 2) * f.s, left: innerWidth / 2 + f.mx - ((x[1] - x[0]) / 2) * f.s, right: innerWidth / 2 + f.mx + ((x[1] - x[0]) / 2) * f.s }; }
}
function spread(list, pos, size, gap, lo, hi) {
  if (!list.length) return; const need = list.reduce((s, l) => s + l[size], 0); gap = Math.min(gap, Math.max(2, (hi - lo - need) / Math.max(1, list.length - 1)));
  for (let k = 0; k < 40; k++) { for (let i = 1; i < list.length; i++) { const a = list[i - 1], b = list[i], o = a[pos] + a[size] + gap - b[pos]; if (o > 0) { a[pos] -= o / 2; b[pos] += o / 2; } } }
  list[0][pos] = Math.max(lo, list[0][pos]); for (let i = 1; i < list.length; i++) list[i][pos] = Math.max(list[i][pos], list[i - 1][pos] + list[i - 1][size] + gap);
  const l = list.at(-1); l[pos] = Math.min(l[pos], hi - l[size]); for (let i = list.length - 2; i >= 0; i--) list[i][pos] = Math.min(list[i][pos], list[i + 1][pos] - gap - list[i][size]);
}

// ---------- without WebGL the same places show a picture
class Pictures {
  constructor() { this.img = null; this.key = null; this.loop = this.loop.bind(this); addEventListener('scroll', this.loop, { passive: true }); addEventListener('resize', this.loop); document.addEventListener('pointerover', this.loop); document.addEventListener('focusin', this.loop); this.loop(); }
  loop() { if (this.q) return; this.q = requestAnimationFrame(() => { this.q = 0; frameWant(); page.after(scrollY); let w = page.kind === 'home' ? current : null; if (w && !wide.matches && page.kind === 'home') w = null; this.show(w); if (pending !== null) this.loop(); }); }
  show(w) {
    if ((w && w.key) !== this.key) { this.key = w && w.key; if (this.img) { const o = this.img; o.style.opacity = 0; o.style.transform += ' translateY(-60px)'; setTimeout(() => o.remove(), 900); this.img = null; } if (w && w.cutout) { const i = new Image(); i.id = 'float'; i.alt = ''; if (!w.model && !w.clear) i.className = 'print'; i.style.opacity = 0; i.src = w.cutout; i.onload = () => { if (this.img === i) { i.style.opacity = 1; this.put(i, w); } }; this.img = i; document.body.append(i); this.put(i, w, 60); } }
    else if (this.img && w) this.put(this.img, w);
  }
  put(i, w, dy = 0) { const r = w.rect, a = i.naturalWidth / i.naturalHeight || 1, k = Math.min(r.w, r.h * a) * (w.model ? 1.45 : 0.96); i.style.width = `${k}px`; i.style.height = `${k / a}px`; i.style.transform = `translate(${r.x - k / 2}px,${r.y - k / a / 2 + dy}px)`; }
}
// the slot on a project page then holds an ordinary image
function plainSlots() { for (const n of $$('noscript')) { const t = document.createElement('div'); t.innerHTML = n.firstElementChild ? n.innerHTML : n.textContent; n.replaceWith(...t.childNodes); } }

// ---------- each frame: what should float now. Fast pointer moves settle first.
let current = null, pending = null, since = 0;
function frameWant() {
  const y = scrollY; if (Math.abs(y - lastY) > 0.5) { dir = y > lastY ? 1 : -1; lastY = y; }
  let w = page.want(y); if (w && !w.model && !w.image && !w.video) w = null; const t = performance.now(), k = w ? w.key : '';
  if (k !== (current ? current.key : '')) { if (pending !== k) { pending = k; since = t; } if (t - since < (current ? 110 : 0)) return current; }
  pending = null; current = w; return w;
}
let loadingRow = null;
function want() {
  const w = frameWant(); want.dir = dir;
  if (w && w.row && w !== loadingRow) { const c = sky && sky.cache.get(w.key); const li = w.row.parentElement; if (!c) { const a = w.row; w.onLoad = (p) => { a.style.setProperty('--load', p.toFixed(2)); li.classList.toggle('loading', p < 1); }; w.onLoad(0.02); } }
  if (w && !w.onFail) w.onFail = () => { if (w.row) w.row.parentElement.classList.remove('loading'); };
  return w;
}
let warmed = '';
function onFrame(f, dt) {
  page.after(scrollY, dt); for (const s of page.stages) if (s.id === (f && f.key) || s.labels.some((l) => l.o)) s.draw(s.id === (f && f.key) ? f : null, current, dt);
  // once the present one is here, quietly fetch the one most likely to come next
  if (f && f.k > 0.98 && current && warmed !== f.key && !(navigator.connection && navigator.connection.saveData)) { warmed = f.key; let n = null; if (current.row) { const i = page.rows.indexOf(current.row); n = page.rows[i + 1]; } else if (current.scene) { const s = page.stages[page.stages.indexOf(current.scene) + 1]; n = s ? null : null; if (s && !sky.cache.has(s.id)) sky.prefetch({ key: s.id, model: s.id }); } else if (page.stages.length && page.stages[0].id !== f.key) sky.prefetch({ key: page.stages[0].id, model: page.stages[0].id }); else if (page.six) n = page.rows[0]; if (n && (n.dataset.model || n.dataset.image || n.dataset.video) && !sky.cache.has(n.dataset.key)) sky.prefetch(spec(n)); }
}
const wake = () => {};

// ---------- the project's name goes with its model: word by word from the list to the title, and back
function words(el) {
  const out = []; const it = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), size = parseFloat(getComputedStyle(el).fontSize); let n;
  while ((n = it.nextNode())) for (const m of n.data.matchAll(/\S+/g)) { const r = document.createRange(); r.setStart(n, m.index); r.setEnd(n, m.index + m[0].length); const b = r.getBoundingClientRect(); out.push({ text: m[0], x: b.left, y: b.top, h: b.height, size }); }
  return out;
}
const onScreen = (w) => w.length && w.every((a) => a.y > -40 && a.y < VH() + 10);
function lift(el) {
  if (still.matches || !el) return null; const from = words(el); if (!onScreen(from)) return null;
  const color = getComputedStyle(el).color, bits = from.map((a) => { const s = document.createElement('span'); s.className = 'flying name'; s.textContent = a.text; s.setAttribute('aria-hidden', 'true'); s.style.cssText = `font-size:${a.size}px;line-height:${a.h}px;color:${color};transform:translate(${a.x}px,${a.y}px)`; document.body.append(s); return s; });
  el.style.opacity = 0; return { from, bits, color };
}
function land(f, el) {
  const drop = () => f.bits.forEach((b) => b.remove()); const to = el && words(el); if (!to || to.length !== f.from.length || !onScreen(to)) { f.bits.forEach((b) => b.animate({ opacity: [1, 0] }, { duration: 260, fill: 'forwards' }).finished.then(() => b.remove())); return; }
  el.style.opacity = 0; el.style.transition = 'none'; const color = getComputedStyle(el).color;
  Promise.all(f.bits.map((b, i) => { const a = f.from[i], t = to[i]; return b.animate([{ transform: `translate(${a.x}px,${a.y}px)`, color: f.color }, { transform: `translate(${t.x}px,${t.y}px) scale(${t.size / a.size})`, color }], { duration: 1150, easing: 'cubic-bezier(.5,.02,.12,1)', fill: 'both' }).finished; })).catch(() => {}).then(() => { el.style.opacity = ''; drop(); requestAnimationFrame(() => (el.style.transition = '')); });
}

// ---------- moving between pages: the text changes, the model stays
const here = () => location.pathname + location.search;
let going = 0;
async function go(url, { push = true, y = null, name = null, link = null } = {}) {
  const id = ++going, u = new URL(url, location.href), left = location.pathname; let fly = null; $$('.flying').forEach((b) => b.remove());
  try {
    const got = fetch(u.pathname + u.search).then((r) => { if (!r.ok) throw r; return r.text(); });
    fly = lift(name || (scrollY < VH() * 0.5 ? $('h1.name') : null)); root.classList.add('leaving'); const [html] = await Promise.all([got, new Promise((r) => setTimeout(r, still.matches ? 0 : 200))]); if (id !== going) return;
    const doc = new DOMParser().parseFromString(html, 'text/html'); if (!$('main', doc)) throw 0;
    if (push) { history.replaceState({ ...history.state, y: scrollY }, ''); history.pushState({ y: 0 }, '', u); }
    root.classList.add('arriving'); page.unmount(); const m = document.adoptNode($('main', doc)); $('main').replaceWith(m); document.title = doc.title; document.body.dataset.kind = doc.body.dataset.kind; $('meta[name=description]').content = $('meta[name=description]', doc).content;
    if (!root.classList.contains('gl')) plainSlots();
    page = new Page(); const t = u.hash && document.getElementById(decodeURIComponent(u.hash.slice(1)));
    root.style.scrollBehavior = 'auto'; if (y !== null) scrollTo(0, y); else if (t) t.scrollIntoView({ block: page.kind === 'home' ? 'center' : 'start' }); else scrollTo(0, 0); lastY = scrollY; page.measure();
    const used = link && $$('main a').find((a) => a.href === link), li = used && used.closest('.projects li');
    const focus = used || (page.kind === 'home' ? (t ? $('a', t) : $('.site-name')) : t || $('h1')); if (focus) { if (!focus.matches('a')) focus.tabIndex = -1; focus.focus({ preventScroll: true }); }
    if (page.kind === 'home' && li) page.hold(li); else if (page.kind === 'home' && t && y === null) page.hold(t);
    root.classList.toggle('flew', !!fly); if (fly) { const p = (x) => new URL(x.href).pathname; land(fly, page.kind === 'home' || page.six ? (page.kind === 'project' && name ? $('h1') : $('.name', page.rows.find((a) => p(a) === left) || document.createElement('i')) || $('h1.name')) : $('h1.name')); }
    if (sky) sky.glide(1.9); if (dom) dom.loop(); void m.offsetWidth; root.classList.remove('leaving'); requestAnimationFrame(() => root.classList.remove('arriving'));
  } catch (e) { location.href = u.href; }
}
// coming back to the list, the project you left is still the one in the sky until you move on
Page.prototype.hold = function (li) { const a = $('a', li), t0 = performance.now(); let y = scrollY; this.focusRow = a; const free = () => { if (performance.now() - t0 < 1500) { y = scrollY; return; } if (Math.abs(scrollY - y) > 30) { this.focusRow = null; removeEventListener('scroll', free); } }; addEventListener('scroll', free, { passive: true, signal: this.off.signal }); addEventListener('pointermove', (e) => { if (this.hover && this.hover !== a) this.focusRow = null; }, { signal: this.off.signal }); };

const SITE = new URL('../', import.meta.url).pathname;
document.addEventListener('click', (e) => {
  const a = e.target.closest('a'); if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || a.target || a.hasAttribute('download')) return;
  const u = new URL(a.href); if (u.origin !== location.origin || !u.pathname.startsWith(SITE) || !/\/(index\.html)?$/.test(u.pathname) || u.pathname.startsWith(`${SITE}portfolio/`)) return;
  if (u.pathname.replace(/index\.html$/, '') === location.pathname.replace(/index\.html$/, '')) return; // same page: let the browser jump
  e.preventDefault(); const back = a.classList.contains('back') && history.state && history.state.from === u.pathname; if (back) { history.back(); return; }
  const from = location.pathname; history.replaceState({ ...history.state, link: a.href }, ''); go(u, { name: a.querySelector('.name') }).then(() => history.replaceState({ ...history.state, from }, ''));
});
addEventListener('keydown', (e) => { if (e.key === 'Escape' && !e.defaultPrevented && !document.fullscreenElement) { const m = $('.menu[open]'); if (m) { m.open = false; $('summary', m).focus(); return; } const b = $('.back'); if (b) b.click(); } });
document.addEventListener('pointerdown', (e) => { const m = $('.menu[open]'); if (m && !m.contains(e.target)) m.open = false; });
let shown = here();
addEventListener('popstate', (e) => { if (here() === shown && page) { shown = here(); return; } go(location.href, { push: false, y: e.state && e.state.y !== undefined ? e.state.y : null, link: e.state && e.state.link }); });
history.scrollRestoration = 'manual';
setInterval(() => { if (shown !== here()) shown = here(); }, 50);
let saveT; addEventListener('scroll', () => { clearTimeout(saveT); saveT = setTimeout(() => history.replaceState({ ...history.state, y: scrollY }, ''), 160); }, { passive: true });

$('link[rel=icon]').href = $('link[rel=icon]').href;
// ---------- start: text first, the sky's objects after
if (!root.classList.contains('gl')) plainSlots();
page = new Page();
if (history.state && history.state.y) scrollTo(0, history.state.y); else if (location.hash) { const t = document.getElementById(decodeURIComponent(location.hash.slice(1))); if (t) { t.scrollIntoView({ block: page.kind === 'home' ? 'center' : 'start' }); if (page.kind === 'home' && $('a', t)) page.hold(t); } }
page.measure(); if (document.fonts) document.fonts.ready.then(() => page.measure());
let sizeT; const resized = () => { page.measure(); if (sky) sky.resize(); }; addEventListener('resize', () => { resized(); clearTimeout(sizeT); sizeT = setTimeout(resized, 250); }); new ResizeObserver(() => page.measure()).observe(document.body);
still.addEventListener('change', () => location.reload()); wide.addEventListener('change', () => location.reload());

function noModels() { sky = null; try { sessionStorage.setItem('flat', '1'); } catch {} root.classList.remove('gl'); const c = $('#air'); if (c) c.remove(); plainSlots(); page.unmount(); page = new Page(); if (!dom) dom = new Pictures(); }
async function startSky() {
  try {
    const { createSky } = await import('./sky3d.js'); const c = document.createElement('canvas'); c.id = 'air'; c.setAttribute('aria-hidden', 'true'); $('.sky').after(c);
    sky = await createSky(c, { want, onFrame, still: still.matches }); addEventListener('sky-lost', noModels, { once: true }); window.sky = sky;
    if (document.hidden) document.addEventListener('visibilitychange', () => {}, { once: true }); else sky.start(); document.addEventListener('visibilitychange', () => { if (sky) document.hidden ? sky.stop() : sky.start(); });
  } catch (e) { noModels(); }
}
if (root.classList.contains('gl')) { const go3 = () => (window.requestIdleCallback ? requestIdleCallback(startSky, { timeout: 700 }) : setTimeout(startSky, 120)); // only after the browser reports that the text has been drawn
  const drawn = () => new Promise((ok) => { try { new PerformanceObserver((l, o) => { if (l.getEntriesByName('first-contentful-paint').length) { o.disconnect(); ok(); } }).observe({ type: 'paint', buffered: true }); } catch { ok(); } setTimeout(ok, 3000); });
  const painted = () => Promise.all([document.fonts ? document.fonts.ready : 0, drawn()]).then(() => requestAnimationFrame(go3)); if (document.readyState === 'complete') painted(); else addEventListener('load', painted, { once: true }); } else dom = new Pictures();
