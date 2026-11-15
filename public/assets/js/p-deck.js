(() => {
'use strict';
/* Tumble deck: tumpukan screenshot berdiri di tepi, kartu depan jatuh rata ke lantai, tumpukan maju.
   Port vanilla dari komponen React "tumble-deck-showcase" (satu angka posisi menggerakkan semuanya). */
const root = document.querySelector('[data-td]');
if (!root) return;
const stage = root.querySelector('.td__stage');
const scene = root.querySelector('[data-td-scene]');
const cards = Array.from(root.querySelectorAll('.td__src li')).map(li => ({ src: li.dataset.src, alt: li.dataset.alt, cat: li.dataset.cat, title: li.dataset.title || li.dataset.cat, info: li.dataset.info || '' }));
const n = cards.length;
if (!n || !scene) return;
const ASPECT = 1.7, DEPTH = 5, POOL = DEPTH + 5;
const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp01 = v => (v < 0 ? 0 : v > 1 ? 1 : v);
const wrap = (k, m) => ((k % m) + m) % m;
function fallAngle(t) {
  const u = clamp01(t), land = 0.78;
  if (u <= land) { const k = u / land; return -90 * k * k * k; }
  const k = (u - land) / (1 - land);
  return -90 + 6 * Math.sin(Math.PI * k) * (1 - k);
}
function deckAdvance(pos) {
  const i = Math.floor(pos), f = pos - i, k = clamp01((f - 0.28) / 0.6);
  return i + k * k * (3 - 2 * k);
}
function cardPose(k, pos) {
  const t = pos - k;
  const lift = (k - Math.floor(pos) + 3) * 0.6;
  if (t >= 1) return { angle: -90, z: 0, lift, opacity: t < 3 ? 1 : 0, flat: true };
  if (t > 0) return { angle: fallAngle(t), z: 0, lift, opacity: 1, flat: false };
  const rel = k - deckAdvance(pos);
  return { angle: 0, z: -Math.max(rel, 0), lift: 0, opacity: clamp01(DEPTH + 1 - rel), flat: false };
}
const els = [], imgs = [], slotK = [];
for (let j = 0; j < POOL; j++) {
  const c = document.createElement('div');
  c.className = 'td__card';
  const im = document.createElement('img');
  im.alt = ''; im.width = 1200; im.height = 900; im.draggable = false; im.decoding = 'async';
  c.appendChild(im); scene.appendChild(c);
  els.push(c); imgs.push(im);
}
root.classList.add('is-ready');
const geo = { h: 200, gap: 48 };
let pos = 0, target = 0, raf = 0, last = 0;
const catEl = root.querySelector('[data-td-cat]'), cntEl = root.querySelector('[data-td-count]');
const bigEl = root.querySelector('[data-td-big]'), infoEl = root.querySelector('[data-td-info]');
function swap(el, text) {
  if (!el || el.textContent === text) return;
  el.textContent = text;
  if (reduce) return;
  el.classList.remove('is-swap'); void el.offsetWidth; el.classList.add('is-swap');
}
let shown = -1;
function label() {
  const i = wrap(Math.round(target), n);
  if (i === shown) return;
  shown = i;
  if (catEl) catEl.textContent = cards[i].cat;
  if (cntEl) cntEl.textContent = (i + 1) + ' / ' + n;
  swap(bigEl, cards[i].title);
  swap(infoEl, cards[i].info);
}
function paint() {
  const base = Math.floor(pos) - 2;
  for (let j = 0; j < POOL; j++) {
    const el = els[j], img = imgs[j];
    const k = base + wrap(j - base, POOL);
    if (slotK[j] !== k) {
      slotK[j] = k;
      const c = cards[wrap(k, n)];
      img.src = c.src; img.alt = c.alt;
    }
    const p = cardPose(k, pos);
    el.style.transform = 'translate3d(0,' + (-p.lift) + 'px,' + (p.z * geo.gap) + 'px) rotateX(' + p.angle + 'deg)';
    el.style.opacity = String(p.opacity);
    el.style.visibility = p.opacity > 0 ? 'visible' : 'hidden';
    el.style.setProperty('--td-shade', String(p.flat ? 0.06 : (-p.angle / 90) * 0.06));
  }
}
function fit() {
  const W0 = stage.clientWidth, H0 = stage.clientHeight;
  if (!W0 || !H0) return;
  const wFrac = W0 < 420 ? 0.76 : 0.655;
  const h = Math.max(60, Math.min((W0 * wFrac) / ASPECT, H0 * 0.46, 620));
  const top = H0 / 2 - 0.62 * h;
  geo.h = h; geo.gap = 0.24 * h;
  scene.style.perspective = (6 * h) + 'px';
  scene.style.perspectiveOrigin = '50% ' + (top - 1.66 * h) + 'px';
  stage.style.setProperty('--td-w', (h * ASPECT) + 'px');
  stage.style.setProperty('--td-h', h + 'px');
  stage.style.setProperty('--td-top', top + 'px');
  paint();
}
function follow(now) {
  const dt = last ? Math.min(0.1, (now - last) / 1000) : 1 / 60;
  last = now;
  pos += (target - pos) * (1 - Math.exp(-dt * 9));
  if (Math.abs(target - pos) < 2e-3) { pos = target; raf = 0; last = 0; paint(); return; }
  paint();
  raf = requestAnimationFrame(follow);
}
function push(to) {
  target = Math.max(Math.round(pos) - 3, Math.min(Math.round(pos) + 3, to));
  label();
  if (reduce) { pos = target; paint(); }
  else if (!raf) { last = 0; raf = requestAnimationFrame(follow); }
}
const step = dir => { touch(); push(Math.round(target) + dir); };
const settle = bias => push(bias > 0 ? Math.floor(target + 0.7) : bias < 0 ? Math.ceil(target - 0.7) : Math.round(target));
let lastTouch = 0;
const touch = () => { lastTouch = Date.now(); };
let drag = null, dragged = false;
stage.addEventListener('pointerdown', e => { if (e.button !== 0) return; drag = { id: e.pointerId, x: e.clientX, y: e.clientY, travel: 0, dir: 0 }; dragged = false; });
stage.addEventListener('pointermove', e => {
  if (!drag || e.pointerId !== drag.id) return;
  const dx = drag.x - e.clientX, dy = drag.y - e.clientY;
  if (!dragged && Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy)) { dragged = true; stage.setPointerCapture(e.pointerId); }
  if (!dragged) return;
  drag.x = e.clientX; drag.travel += Math.abs(dx);
  if (dx) drag.dir = Math.sign(dx);
  touch();
  if (!reduce) push(target + dx / (geo.h * 1.1));
});
const end = e => {
  if (!drag || e.pointerId !== drag.id) return;
  if (dragged) { if (reduce) push(Math.round(target) + (drag.dir || 0)); else settle(drag.dir); }
  drag = null;
};
stage.addEventListener('pointerup', end);
stage.addEventListener('pointercancel', end);
stage.addEventListener('click', () => { if (!dragged) step(1); });
root.addEventListener('keydown', e => {
  if (e.target !== root) return;
  if (['ArrowRight', 'ArrowDown', ' ', 'Enter'].includes(e.key)) { e.preventDefault(); step(1); }
  else if (['ArrowLeft', 'ArrowUp'].includes(e.key)) { e.preventDefault(); step(-1); }
});
const bp = root.querySelector('[data-td-prev]'), bn = root.querySelector('[data-td-next]');
if (bp) bp.addEventListener('click', () => step(-1));
if (bn) bn.addEventListener('click', () => step(1));
/* putar otomatis pelan saat terlihat; berhenti saat disentuh, difokus, atau tab tersembunyi */
let visible = false, hover = false;
if ('IntersectionObserver' in window) new IntersectionObserver(es => { visible = es[0].isIntersecting; }, { threshold: 0.35 }).observe(root);
root.addEventListener('pointerenter', () => { hover = true; });
root.addEventListener('pointerleave', () => { hover = false; });
if (!reduce) setInterval(() => { if (visible && !hover && !document.hidden && !root.contains(document.activeElement) && Date.now() - lastTouch > 3500) push(Math.round(target) + 1); }, 2800);
if ('ResizeObserver' in window) new ResizeObserver(fit).observe(stage); else window.addEventListener('resize', fit);
fit(); label();
})();
