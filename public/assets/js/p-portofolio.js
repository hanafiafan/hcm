(() => {
'use strict';
const root = document.querySelector('[data-portofolio]');
if (!root) return;
const html = document.documentElement;
const cards = Array.from(document.querySelectorAll('.actu[data-sect]'));
const dds = Array.from(root.querySelectorAll('[data-dd]'));
const kosong = root.querySelector('[data-kosong]');
const state = { sect: '', svc: '', fmt: '' };
const q = new URLSearchParams(location.search);
state.sect = q.get('secteur') || ''; state.svc = q.get('layanan') || ''; state.fmt = q.get('format') || '';

const ok = (c) => (!state.sect || c.dataset.sect === state.sect) && (!state.svc || c.dataset.svc === state.svc) && (!state.fmt || c.dataset.fmt === state.fmt);

function render() {
  cards.forEach((c) => { c.hidden = !ok(c); });
  let n = 0; cards.forEach((c) => { if (!c.hidden) n++; });
  const vid = document.getElementById('video');
  if (vid) vid.hidden = !vid.querySelector('.actu:not([hidden])');
  if (kosong) kosong.hidden = n > 0;
  dds.forEach((d) => {
    const k = d.dataset.dd, v = state[k], btn = d.querySelector('.dd__btn'), lab = btn.querySelector('[data-lab]');
    const opts = Array.from(d.querySelectorAll('[role=option]'));
    // jumlah proyek per opsi, dihitung dengan filter lain yang sedang aktif
    opts.forEach((o) => {
      o.setAttribute('aria-selected', String(o.dataset.v === v));
      const cnt = o.querySelector('.dd__n');
      if (cnt) cnt.textContent = cards.filter((c) => (o.dataset.v === '' || c.dataset[k] === o.dataset.v) && Object.keys(state).every((j) => j === k || !state[j] || c.dataset[j] === state[j])).length;
    });
    const cur = opts.find((o) => o.dataset.v === v);
    lab.textContent = v && cur ? cur.dataset.t : d.dataset.label;
    if (v) btn.setAttribute('data-set', ''); else btn.removeAttribute('data-set');
  });
}
function closeAll(except) {
  dds.forEach((d) => { if (d === except) return; d.querySelector('.dd__btn').setAttribute('aria-expanded', 'false'); d.querySelector('.dd__list').hidden = true; });
}
dds.forEach((d) => {
  const btn = d.querySelector('.dd__btn'), list = d.querySelector('.dd__list');
  btn.addEventListener('click', () => {
    const open = btn.getAttribute('aria-expanded') !== 'true';
    closeAll(d); btn.setAttribute('aria-expanded', String(open)); list.hidden = !open;
  });
  list.addEventListener('click', (e) => {
    const o = e.target.closest('[role=option]'); if (!o) return;
    state[d.dataset.dd] = o.dataset.v; render(); closeAll(); btn.focus();
  });
});
document.addEventListener('click', (e) => { if (!e.target.closest('[data-dd]')) closeAll(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeAll(); });

// Mosaik / Grid: memakai kunci tampilan yang sama dengan halaman Berita
const vues = Array.from(root.querySelectorAll('[data-bascule]'));
vues.forEach((b) => b.addEventListener('click', () => {
  const v = b.dataset.bascule;
  if (v === 'grille') html.setAttribute('data-actus-vue', 'grille'); else html.removeAttribute('data-actus-vue');
  vues.forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
}));
render();
})();
