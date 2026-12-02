/**
 * Single source of truth for brand-level values.
 * Page content references these through %%tokens%% (see src/lib/tokens.ts).
 * DUMMY: origin/domain belum final ("Menyusul" di docs). Ganti saat domain tersedia.
 */
export const SITE = {
  name: 'HCM',
  fullName: 'HAN Creative Marketing',
  origin: 'https://hancreativemarketing.com',
  /** Bare domain, used in e-mail addresses and sub-domains. */
  domain: 'hancreativemarketing.com',
  email: 'hancreativemarketing@gmail.com',
  phone: '+62 857-3205-2021',
  phoneIntl: '+62 857-3205-2021',
  phoneHref: '+6285732052021',
  wa: '6285732052021',
  foundedYear: 2016,
  copyrightYear: 2026,
  themeColor: '#1730FC',
  /** Cache-busting suffix appended to /assets/css|js URLs. */
  assetVersion: 'hcm77',
  social: {
    instagram: 'https://www.instagram.com/hancreative.marketing/',
    tiktok: 'https://www.tiktok.com/@hancreative.marketing',
  },
} as const;
