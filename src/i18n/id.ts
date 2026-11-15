import { SITE } from '../config/site';
import type { Dict } from './types';

const shapes = {
  conseil: { shape: 'sceau', color: 'lavande' },
  direction: { shape: 'fleur', color: 'papaye' },
  web: { shape: 'etoile-huit', color: 'citron' },
  activation: { shape: 'trefle', color: 'vert' },
  konten: { shape: 'etoile-dix', color: 'saumon' },
};

const services = [
  { href: 'layanan-marketplace-ads', label: 'Marketplace & Ads', sub: 'Jadikan toko mesin penjualan', shape: shapes.conseil },
  { href: 'layanan-creative-visual', label: 'Creative Visual', sub: 'Visual produk yang bikin stop scroll', shape: shapes.direction },
  { href: 'layanan-website', label: 'Website', sub: 'Etalase digital yang kerja 24/7', shape: shapes.web },
  { href: 'layanan-konten', label: 'Konten', sub: 'Konten yang bikin brand terus hadir', shape: shapes.konten },
  { href: 'layanan-kol-live', label: 'KOL & Live', sub: 'Jangkau audiens, langsung closing', shape: shapes.activation },
];

export const id: Dict = {
  base: '',
  home: './',
  skip: 'Lompat ke konten',
  logoLabel: (b) => `${b}, kembali ke beranda`,
  burger: 'Menu',
  navLabel: 'Navigasi utama',
  menuAria: 'Menu',
  cta: { href: 'kontak', label: 'Hubungi kami' },
  closing: {
    title: ['Grow your brand with ', 'HAN', ' Creative ', 'Marketing'],
    lead: 'Punya brand, target, atau pertanyaan? Tim kami siap membantu.',
  },
  services: {
    href: 'layanan',
    label: 'Layanan',
    submenuLabel: 'Submenu Layanan',
    lead: ['Lima lini, satu ', 'tim'],
    all: 'Semua layanan',
    items: services,
  },
  work: {
    href: 'portofolio',
    label: 'Portofolio',
    submenuLabel: 'Submenu Portofolio',
    lead: ['Beragam kategori, satu ', 'komitmen'],
    all: 'Semua portofolio',
    sectorsLabel: 'Per kategori',
    items: [
      { href: 'portofolio?secteur=skincare-dan-beauty', label: 'Skincare & beauty' },
      { href: 'portofolio?secteur=parfum', label: 'Parfum' },
      { href: 'portofolio?secteur=fnb', label: 'F&B' },
      { href: 'portofolio?secteur=fashion-dan-lifestyle', label: 'Fashion & lifestyle' },
      { href: 'portofolio?secteur=pet-care', label: 'Pet care' },
    ],
  },
  about: {
    href: 'tentang',
    label: 'Tentang',
    submenuLabel: 'Submenu Tentang',
    lead: [`${SITE.name}, itu `, 'kami'],
    all: 'Kenali HCM',
    items: [
      { href: 'tentang', label: 'Siapa kami', sub: 'Tim, nilai, dan perjalanan kami' },
      { href: 'komitmen', label: 'Komitmen', sub: 'Nilai dan rekam jejak kami' },
      { href: 'cara-kerja', label: 'Cara kerja', sub: 'Lima tahap menuju growth' },
      { href: 'alat', label: 'Alat', sub: 'Bedah Brand dan perangkat kerja' },
    ],
  },
  news: { href: 'berita', label: 'Berita' },
  menuPhoneLabel: 'WA',
  clocksLabel: 'Waktu setempat (WIB)',
  clocks: [{ code: 'WIB', label: 'Waktu Indonesia Barat', href: 'kontak', tz: 'Asia/Jakarta' }],
  anchors: {
    navLabel: 'Bagian halaman',
    links: [
      { href: '#fiche', label: 'Ringkasan' },
      { href: '#deroule', label: 'Alur' },
      { href: '#experts', label: 'Tim ahli' },
      { href: '#pour-qui', label: 'Untuk siapa' },
      { href: '#questions', label: 'FAQ' },
    ],
    cta: { href: '#reserver', label: 'Jadwalkan Bedah Brand' },
  },
  footer: {
    group: {
      label: 'Keluarga HAN',
      parentAlt: 'HAN',
      listLabel: 'Tiga usaha dalam keluarga HAN',
      items: [
        {
          href: 'tentang', verb: 'Kenali', external: false,
          logo: { src: 'assets/img/marque/logo-hcm.png', alt: 'HCM', width: 640, height: 296 },
          act: 'Marketing',
          text: 'HAN Creative Marketing membantu brand tumbuh terukur di Shopee dan TikTok Shop lewat strategi digital yang menyeluruh.',
          link: 'Growth partner brand',
        },
        {
          href: 'https://hancreativestudio.id/', verb: 'Kunjungi', external: true,
          logo: { src: 'assets/img/marque/grup-hcs.png', alt: 'HCS (HAN Creative Studio)', width: 520, height: 186 },
          act: 'Kreatif',
          text: 'HAN Creative Studio adalah divisi kreatif yang memproduksi aset visual profesional: foto, video, dan konten digital untuk membangun identitas brand.',
          link: 'One Stop Branding Solution',
        },
        {
          href: 'https://hellens.dev/', verb: 'Kunjungi', external: true,
          logo: { src: 'assets/img/marque/grup-hellens.png', alt: 'Hellens', width: 420, height: 267 },
          act: 'Developer',
          text: 'Hellens Developer membangun website, dashboard, integrasi sistem, dan automasi bisnis.',
          link: 'Website, automasi & sistem',
        },
      ],
    },
    colsLabel: 'Kaki halaman',
    columns: [
      { label: 'Layanan', links: services },
      {
        label: 'Perusahaan',
        links: [
          { href: 'tentang', label: 'Siapa kami' },
          { href: 'komitmen', label: 'Komitmen' },
          { href: 'alat', label: 'Alat' },
          { href: 'cara-kerja', label: 'Cara kerja' },
          { href: 'glosarium', label: 'Glosarium' },
          { href: 'berita', label: 'Berita' },
          { href: 'bedah-brand', label: 'Bedah Brand gratis' },
        ],
      },
    ],
    studioLabel: 'Area layanan',
    contactLabel: 'Hubungi kami',
    newTab: ' (tab baru)',
    cursor: `Sejak ${SITE.foundedYear}`,
    legal: [
      { href: 'kebijakan-privasi', label: 'Kebijakan privasi' },
      { href: 'syarat-ketentuan', label: 'Syarat & ketentuan' },
    ],
    cookies: 'Pengaturan cookie',
  },
};
