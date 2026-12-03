import { dbGet } from './db.ts';

export interface RedirectRule {
  from: string;
  to: string;
}

export interface PluginsConfig {
  tracking: {
    ga4Id: string;
    ga4PropertyId: string;
    ga4ServiceAccountJson: string;
    metaPixelId: string;
    metaAccessToken: string;
    tiktokPixelId: string;
    tiktokAccessToken: string;
    clarityId: string;
    googleAdsId: string;
    googleVerification: string;
    customHeadHtml: string;
    customBodyHtml: string;
  };
  promoBar: {
    enabled: boolean;
    text: string;
    linkText: string;
    linkHref: string;
    bgColor: string;
  };
  floatingWa: {
    enabled: boolean;
    label: string;
    prefill: string;
  };
  redirects: RedirectRule[];
  maintenance: {
    enabled: boolean;
    title: string;
    message: string;
  };
}

export const DEFAULT_PLUGINS: PluginsConfig = {
  tracking: {
    ga4Id: '',
    ga4PropertyId: '',
    ga4ServiceAccountJson: '',
    metaPixelId: '',
    metaAccessToken: '',
    tiktokPixelId: '',
    tiktokAccessToken: '',
    clarityId: '',
    googleAdsId: '',
    googleVerification: '',
    customHeadHtml: '',
    customBodyHtml: '',
  },
  promoBar: {
    enabled: false,
    text: 'Konsultasi & Bedah Brand gratis untuk pemilik brand Shopee & TikTok Shop.',
    linkText: 'Jadwalkan sekarang',
    linkHref: 'bedah-brand',
    bgColor: '#1730fc',
  },
  floatingWa: {
    enabled: false,
    label: 'Konsultasi via WA',
    prefill: 'Halo HCM, saya ingin konsultasi mengenai brand saya.',
  },
  redirects: [
    { from: 'layanan-web-konten', to: '/layanan-website' },
  ],
  maintenance: {
    enabled: false,
    title: 'Website Sedang Dalam Pembaruan',
    message: 'Kami sedang memperbarui halaman. Silakan hubungi tim kami lewat WhatsApp jika butuh bantuan cepat.',
  },
};

export async function getPluginsConfig(): Promise<PluginsConfig> {
  const row = await dbGet<{ value_json: string }>('SELECT value_json FROM site_settings WHERE key = ?', ['plugins']);
  if (!row) return DEFAULT_PLUGINS;
  try {
    const parsed = JSON.parse(row.value_json) as Partial<PluginsConfig>;
    return {
      tracking: { ...DEFAULT_PLUGINS.tracking, ...(parsed.tracking || {}) },
      promoBar: { ...DEFAULT_PLUGINS.promoBar, ...(parsed.promoBar || {}) },
      floatingWa: { ...DEFAULT_PLUGINS.floatingWa, ...(parsed.floatingWa || {}) },
      redirects: Array.isArray(parsed.redirects) ? parsed.redirects : DEFAULT_PLUGINS.redirects,
      maintenance: { ...DEFAULT_PLUGINS.maintenance, ...(parsed.maintenance || {}) },
    };
  } catch {
    return DEFAULT_PLUGINS;
  }
}

/** Public-safe plugin config for unauthenticated /api/v1/* endpoints (strips API secrets & tokens). */
export async function getPublicPluginsConfig(): Promise<PluginsConfig> {
  const full = await getPluginsConfig();
  return {
    ...full,
    tracking: {
      ...full.tracking,
      ga4PropertyId: '',
      ga4ServiceAccountJson: '',
      metaAccessToken: '',
      tiktokAccessToken: '',
    },
  };
}
