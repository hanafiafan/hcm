(() => {
const maux = document.querySelector('[data-hc-maux]');
if (!maux) return;
const cases = [...maux.querySelectorAll('input[type="checkbox"]')];
const phrases = [...document.querySelectorAll('[data-hc-v]')];
const entete = document.querySelector('[data-hc-entete]')?.textContent.trim() ?? '';
const msg = document.getElementById('fm-message');
const bloc = (coches) => (coches.length
? `${entete}\n${coches.map((c) => `- ${c.closest('label').querySelector('.hc-mal__t').textContent.trim()}`).join('\n')}\n\n`
: '');
let pose = bloc(cases.filter((c) => c.checked));
if (!msg?.value.startsWith(pose)) pose = '';
const maj = () => {
const coches = cases.filter((c) => c.checked);
const palier = coches.length >= 3 ? 3 : coches.length ? 1 : 0;
phrases.forEach((p) => { p.hidden = Number(p.dataset.hcV) !== palier; });
if (!msg || !msg.value.startsWith(pose)) return;
const neuf = bloc(coches);
if (neuf === pose) return;
msg.value = neuf + msg.value.slice(pose.length);
pose = neuf;
msg.dispatchEvent(new Event('input', { bubbles: true }));
};
maux.addEventListener('change', maj);
maj();
})();
(() => {
const piste = document.querySelector('.hc-piste');
const recit = document.querySelector('.hc-recit');
const fiche = document.querySelector('[data-hc-fiche]');
const etapes = document.querySelector('.hc-etapes');
if (!piste || !recit || !fiche || !etapes || !('IntersectionObserver' in window) || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
const blocs = [...fiche.querySelectorAll('.hc-fiche__bloc')];
const lignes = [...etapes.children];
const avance = [...piste.querySelectorAll('.hc-avance i')];
const large = matchMedia('(min-width: 1001px)');
let actif = -1;
blocs.forEach((b, i) => { b.id = `hc-partie-${i + 1}`; lignes[i].id = `hc-onglet-${i + 1}`; });
const montre = (i) => {
actif = i;
blocs.forEach((b, j) => { b.toggleAttribute('data-actif', j === i); b.toggleAttribute('data-vu', j === i); });
lignes.forEach((l, j) => { l.toggleAttribute('data-actif', j === i); l.setAttribute('aria-selected', String(j === i)); l.tabIndex = j === i ? 0 : -1; });
avance.forEach((a, j) => { a.toggleAttribute('data-fait', j < i); a.toggleAttribute('data-actif', j === i); });
};
const course = () => {
const r = piste.getBoundingClientRect();
const haut = parseFloat(getComputedStyle(recit).top) || 0;
return { r, haut, long: Math.max(1, r.height - recit.offsetHeight) };
};
const suit = () => {
if (!large.matches) return;
const { r, haut, long } = course();
const p = Math.min(1, Math.max(0, (haut - r.top) / long));
const i = Math.min(3, Math.floor(p * 4));
if (i !== actif) montre(i);
recit.style.setProperty('--p', Math.min(1, p * 4 - i).toFixed(3));
};
let attend = false;
addEventListener('scroll', () => { if (!attend) { attend = true; requestAnimationFrame(() => { attend = false; suit(); }); } }, { passive: true });
addEventListener('resize', suit, { passive: true });
const va = (i) => {
const { r, haut, long } = course();
scrollTo({ top: scrollY + r.top - haut + long * (i + 0.5) / 4, behavior: 'smooth' });
};
const ranger = () => {
const l = large.matches;
if (l) { etapes.setAttribute('role', 'tablist'); etapes.setAttribute('aria-label', 'Les quatre parties de la fiche'); }
else { etapes.removeAttribute('role'); etapes.removeAttribute('aria-label'); }
blocs.forEach((b, i) => {
(l ? fiche : lignes[i]).append(b);
['data-vu', 'data-actif'].forEach((a) => b.removeAttribute(a));
if (l) { b.setAttribute('role', 'tabpanel'); b.setAttribute('aria-labelledby', lignes[i].id); }
else { b.removeAttribute('role'); b.removeAttribute('aria-labelledby'); }
});
lignes.forEach((x, i) => {
if (l) { x.setAttribute('role', 'tab'); x.setAttribute('aria-controls', blocs[i].id); }
else { ['role', 'aria-controls', 'aria-selected', 'tabindex', 'data-actif'].forEach((a) => x.removeAttribute(a)); }
});
actif = -1;
suit();
};
[piste, fiche, etapes].forEach((x) => x.setAttribute('data-anime', ''));
ranger();
large.addEventListener('change', ranger);
etapes.addEventListener('click', (e) => {
const l = e.target.closest('.hc-etape');
if (large.matches && l && !e.target.closest('a')) va(lignes.indexOf(l));
});
etapes.addEventListener('keydown', (e) => {
if (!large.matches) return;
const d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
if (!d) return;
e.preventDefault();
const i = Math.min(3, Math.max(0, actif + d));
montre(i);
lignes[i].focus({ preventScroll: true });
va(i);
});
const parBloc = new IntersectionObserver((es) => es.forEach((e) => {
if (e.isIntersecting && !large.matches) e.target.setAttribute('data-vu', '');
}), { threshold: 0.35 });
blocs.forEach((b) => parBloc.observe(b));
})();
(() => {
const barre = document.querySelector('[data-hc-barre]');
const caches = [document.querySelector('.vl-haut'), document.getElementById('reserver'), document.querySelector('.pied-revele')];
if (!barre || caches.includes(null) || !('IntersectionObserver' in window)) return;
barre.hidden = false;
const vus = new Map();
const io = new IntersectionObserver((es) => {
es.forEach((e) => vus.set(e.target, e.isIntersecting));
barre.toggleAttribute('data-on', !caches.some((c) => vus.get(c)));
});
caches.forEach((c) => io.observe(c));
})();
(() => {
const liens = [...document.querySelectorAll('[data-ancre]')];
const sections = [...document.querySelectorAll('main section')].filter((s) => !s.parentElement.closest('main section'));
if (!liens.length || !('IntersectionObserver' in window)) return;
const io = new IntersectionObserver((es) => es.forEach((e) => {
if (!e.isIntersecting) return;
const h = `#${e.target.id}`;
liens.forEach((a) => { if (a.getAttribute('href') === h) a.setAttribute('aria-current', 'location'); else a.removeAttribute('aria-current'); });
}), { rootMargin: '-45% 0px -54% 0px' });
sections.forEach((s) => io.observe(s));
})();
(() => {
const form = document.getElementById('fm');
const etroit = matchMedia('(max-width: 900px)');
if (!form) return;
document.addEventListener('click', (e) => {
if (!etroit.matches || e.defaultPrevented || !e.target.closest('a[href="#reserver"]')) return;
e.preventDefault();
form.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
});
})();
