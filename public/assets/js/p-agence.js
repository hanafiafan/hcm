(() => {
'use strict';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const mqReduce = matchMedia('(prefers-reduced-motion: reduce)');
const fine = matchMedia('(hover: hover) and (pointer: fine)');
const ecouter = (mq, f) => (mq.addEventListener ? mq.addEventListener('change', f) : mq.addListener(f));
const frise = $('[data-frise]');
if (frise) {
const liste = $('ol', frise), lignes = $$('li', liste), big = $('[data-an-big]');
let centres = [], H = 1, cur = -2, vivant = false;
const regler = k => {
if (k === cur) return;
cur = k;
lignes.forEach((l, i) => { l.classList.toggle('is-lu', i <= k); l.classList.toggle('is-cur', i === k); });
const y = k < 0 ? 0 : centres[k];
frise.style.setProperty('--y', y.toFixed(1) + 'px');
frise.style.setProperty('--p', (y / H).toFixed(4));
frise.style.setProperty('--k', Math.max(0, k));
frise.classList.toggle('is-parti', k >= 0);
if (big) big.style.setProperty('--k', Math.max(0, k));
};
const maj = () => {
if (!vivant) return;
const repere = innerHeight * .58 - frise.getBoundingClientRect().top;
let k = -1;
centres.forEach((c, i) => { if (c <= repere) k = i; });
regler(k);
};
const mesurer = () => {
vivant = !mqReduce.matches;
frise.classList.toggle('is-vivant', vivant);
const haut = frise.getBoundingClientRect().top;
centres = lignes.map(l => { const r = l.getBoundingClientRect(); return r.top - haut + r.height / 2; });
H = Math.max(1, frise.offsetHeight);
cur = -2;
if (vivant) maj();
else regler(lignes.length - 1);
};
let tic = false;
window.addEventListener('scroll', () => { if (!tic) { tic = true; requestAnimationFrame(() => { tic = false; maj(); }); } }, { passive: true });
let attente;
window.addEventListener('resize', () => { clearTimeout(attente); attente = setTimeout(mesurer, 150); });
if (document.fonts && document.fonts.ready) document.fonts.ready.then(mesurer);
window.addEventListener('load', mesurer);
ecouter(mqReduce, mesurer);
mesurer();
}
})();
