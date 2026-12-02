(() => {
'use strict';
/* Animasi menggambar pita ada di dalam file SVG dan mulai saat gambar dimuat. Di beranda, layar pembuka
   (.hh__rideau) menutupi hero selama beberapa detik, jadi animasinya habis sebelum terlihat.
   Begitu layar pembuka dilepas, pita dimuat ulang lewat URL lain agar animasi dimulai saat hero tampil. */
const root = document.documentElement;
const rideau = document.querySelector('.hh__rideau');
if (!rideau) return;
const go = () => ['pink', 'white', 'peri'].forEach(n =>
  root.style.setProperty('--rb-' + n, 'url("/assets/img/bg/ribbon-' + n + '.svg?v=r5&go=1")'));
const parent = rideau.parentNode;
const mo = new MutationObserver(() => { if (!rideau.isConnected) { mo.disconnect(); go(); } });
mo.observe(parent, { childList: true });
setTimeout(() => { if (rideau.isConnected) return; mo.disconnect(); go(); }, 8000);
})();
