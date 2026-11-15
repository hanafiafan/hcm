(() => {
'use strict';
const root = document.querySelector('[data-lyr]');
if (!root) return;
const items = Array.from(root.querySelectorAll('.lyr__item'));
const cap = root.querySelector('.lyr__cap');
const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const hover = window.matchMedia('(hover: hover)').matches;
const idle = () => { cap.textContent = hover ? cap.dataset.def : cap.dataset.defTouch; };
let flipped = -1;
let lastX = 0;
function say(i) {
  const b = items[i].querySelector('.lyr__badge');
  const open = flipped === i;
  cap.innerHTML = '';
  const s = document.createElement('strong');
  s.textContent = b.dataset.n + ' — ' + b.dataset.r;
  cap.append(s, open ? b.dataset.bio + ' (klik lagi atau tekan Esc untuk membalikkan)' : 'Klik untuk membalik lencana');
}
function restart(el, cls) {
  el.classList.remove(cls);
  void el.offsetWidth;
  el.classList.add(cls);
}
function set(i) {
  items.forEach((it, k) => {
    const on = k === i;
    it.classList.toggle('is-flipped', on);
    it.querySelector('.lyr__badge').setAttribute('aria-pressed', String(on));
    it.querySelector('.lyr__face--back').setAttribute('aria-hidden', String(!on));
    it.querySelector('.lyr__face--front').setAttribute('aria-hidden', String(on));
  });
  const prev = flipped;
  flipped = i;
  if (!reduce) {
    if (i >= 0) { restart(items[i], 'is-tug'); }
    else if (prev >= 0) { restart(items[prev], 'is-tug'); }
  }
  if (i >= 0) say(i); else idle();
}
items.forEach((it, i) => {
  const b = it.querySelector('.lyr__badge');
  it.addEventListener('pointerenter', (e) => {
    if (e.pointerType !== 'mouse') return;
    if (!reduce) {
      const r = it.getBoundingClientRect();
      const dir = e.clientX < r.left + r.width / 2 ? 1 : -1;
      const push = Math.min(10, 5 + Math.abs(e.clientX - lastX) * 0.15);
      it.style.setProperty('--kick', (dir * push).toFixed(1) + 'deg');
      restart(it, 'is-kick');
    }
    say(i);
  });
  it.addEventListener('pointerleave', () => { if (flipped < 0) idle(); else say(flipped); });
  it.addEventListener('animationend', (e) => { if (e.target === it) it.classList.remove('is-kick'); });
  b.addEventListener('focus', () => say(i));
  b.addEventListener('click', () => set(flipped === i ? -1 : i));
});
root.addEventListener('pointermove', (e) => { lastX = e.clientX; });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && flipped >= 0) { const b = items[flipped].querySelector('.lyr__badge'); set(-1); b.focus({ preventScroll: true }); } });
items.forEach((it) => { it.querySelector('.lyr__face--back').setAttribute('aria-hidden', 'true'); });
idle();
})();
