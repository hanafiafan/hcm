import { dbGet } from './db.ts';

export interface NavItemConfig {
  href: string;
  label: string;
  sub?: string;
  shape?: { shape: string; color: string };
}

export interface NavGroupConfig {
  href: string;
  label: string;
  submenuLabel: string;
  lead: [string, string];
  all: string;
  sectorsLabel?: string;
  items: NavItemConfig[];
}

export interface FooterGroupCard {
  href: string;
  verb: string;
  external: boolean;
  logo: { src: string; alt: string; width: number; height: number };
  act: string;
  text: string;
  link: string;
}

export interface NavigationConfig {
  cta: { href: string; label: string };
  news: { href: string; label: string };
  closing: {
    title: [string, string, string, string];
    lead: string;
  };
  services: NavGroupConfig;
  work: NavGroupConfig;
  about: NavGroupConfig;
  footer: {
    groupLabel: string;
    groupListLabel: string;
    groupItems: FooterGroupCard[];
    companyColumnLabel: string;
    companyLinks: NavItemConfig[];
    studioLabel: string;
    studioArea: string;
    contactLabel: string;
    cursor: string;
    legal: { href: string; label: string }[];
    cookies: string;
  };
}

export const DEFAULT_NAVIGATION: NavigationConfig = {
  cta: { href: 'kontak', label: 'Hubungi kami' },
  news: { href: 'berita', label: 'Berita' },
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
    items: [
      { href: 'layanan-marketplace-ads', label: 'Marketplace & Ads', sub: 'Jadikan toko mesin penjualan', shape: { shape: 'sceau', color: 'lavande' } },
      { href: 'layanan-creative-visual', label: 'Creative Visual', sub: 'Visual produk yang bikin stop scroll', shape: { shape: 'fleur', color: 'papaye' } },
      { href: 'layanan-website', label: 'Website', sub: 'Etalase digital yang kerja 24/7', shape: { shape: 'etoile-huit', color: 'citron' } },
      { href: 'layanan-konten', label: 'Konten', sub: 'Konten yang bikin brand terus hadir', shape: { shape: 'etoile-dix', color: 'saumon' } },
      { href: 'layanan-kol-live', label: 'KOL & Live', sub: 'Jangkau audiens, langsung closing', shape: { shape: 'trefle', color: 'vert' } },
    ],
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
    lead: ['HCM, itu ', 'kami'],
    all: 'Kenali HCM',
    items: [
      { href: 'tentang', label: 'Siapa kami', sub: 'Tim, nilai, dan perjalanan kami' },
      { href: 'komitmen', label: 'Komitmen', sub: 'Nilai dan rekam jejak kami' },
      { href: 'cara-kerja', label: 'Cara kerja', sub: 'Lima tahap menuju growth' },
      { href: 'alat', label: 'Alat', sub: 'Bedah Brand dan perangkat kerja' },
    ],
  },
  footer: {
    groupLabel: 'Keluarga HAN',
    groupListLabel: 'Tiga usaha dalam keluarga HAN',
    groupItems: [
      {
        href: 'tentang',
        verb: 'Kenali',
        external: false,
        logo: { src: 'assets/img/marque/logo-hcm.png', alt: 'HCM', width: 640, height: 296 },
        act: 'Marketing',
        text: 'HAN Creative Marketing membantu brand tumbuh terukur di Shopee dan TikTok Shop lewat strategi digital yang menyeluruh.',
        link: 'Growth partner brand',
      },
      {
        href: 'https://hancreativestudio.id/',
        verb: 'Kunjungi',
        external: true,
        logo: { src: 'assets/img/marque/grup-hcs.png', alt: 'HCS (HAN Creative Studio)', width: 520, height: 186 },
        act: 'Kreatif',
        text: 'HAN Creative Studio adalah divisi kreatif yang memproduksi aset visual profesional: foto, video, dan konten digital untuk membangun identitas brand.',
        link: 'One Stop Branding Solution',
      },
      {
        href: 'https://hellens.dev/',
        verb: 'Kunjungi',
        external: true,
        logo: { src: 'assets/img/marque/grup-hellens.png', alt: 'Hellens', width: 420, height: 267 },
        act: 'Developer',
        text: 'Hellens Developer membangun website, dashboard, integrasi sistem, dan automasi bisnis.',
        link: 'Website, automasi & sistem',
      },
    ],
    companyColumnLabel: 'Perusahaan',
    companyLinks: [
      { href: 'tentang', label: 'Siapa kami' },
      { href: 'komitmen', label: 'Komitmen' },
      { href: 'alat', label: 'Alat' },
      { href: 'cara-kerja', label: 'Cara kerja' },
      { href: 'glosarium', label: 'Glosarium' },
      { href: 'berita', label: 'Berita' },
      { href: 'bedah-brand', label: 'Bedah Brand gratis' },
    ],
    studioLabel: 'Area layanan',
    studioArea: 'Online, seluruh Indonesia',
    contactLabel: 'Hubungi kami',
    cursor: 'Sejak 2016',
    legal: [
      { href: 'kebijakan-privasi', label: 'Kebijakan privasi' },
      { href: 'syarat-ketentuan', label: 'Syarat & ketentuan' },
    ],
    cookies: 'Pengaturan cookie',
  },
};

export async function getNavigationConfig(): Promise<NavigationConfig> {
  const row = await dbGet<{ value_json: string }>('SELECT value_json FROM site_settings WHERE key = ?', ['navigation']);
  if (!row) return DEFAULT_NAVIGATION;
  try {
    return { ...DEFAULT_NAVIGATION, ...(JSON.parse(row.value_json) as Partial<NavigationConfig>) };
  } catch {
    return DEFAULT_NAVIGATION;
  }
}
