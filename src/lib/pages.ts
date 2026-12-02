import { SITE } from '../config/site';
import { DICT, type Lang } from '../i18n';
import type { Dict } from '../i18n/types';
import { fill } from './tokens';

export interface PreloadHint {
  href: string;
  as?: string;
  type?: string;
  crossorigin?: string;
  fetchpriority?: string;
  [attr: string]: string | undefined;
}

export interface NavCurrent {
  top: Record<string, string>;
  leaf?: string;
}

export interface PageMeta {
  lang: Lang;
  /** Overrides the language default asset/link prefix (the 404 page uses '/'). */
  base?: string;
  /** Language-switch link target when it cannot be derived from `alternates`. */
  switchHref?: string;
  /** 'utility' pages (404, thank-you) emit their SEO tags after the social tags. */
  metaOrder?: 'utility';
  title: string;
  description: string;
  robots?: string;
  canonical: string;
  alternates: { hreflang: string; href: string }[];
  og: {
    type: string; locale: string; title: string; description: string; url: string;
    image: string; imageWidth: string; imageHeight: string; imageType: string; imageAlt: string;
  };
  twitterImage: string;
  article?: { published: string; modified: string; section: string };
  /** Raw tags placed between the social meta tags and the favicon. */
  headBeforeIcon: string[];
  icon: string;
  iconType: string;
  preload: PreloadHint[];
  stylesheets: string[];
  jsonld: string[];
  pageJson?: string;
  /** Raw tags placed at the very end of <head>. */
  headTail: string[];
  gdifilm: Record<string, string>;
  rss: { title: string; href: string };
  body: Record<string, string>;
  /** Raw <script> tags placed right after the mobile menu. */
  beforeMain?: string;
  /** Raw <script> tags closing the <body>. */
  bodyScripts: string;
  headerAncres: boolean;
  /** Active navigation entries: top-level href → aria-current value, plus the active sub-menu leaf. */
  current: NavCurrent;
}

export interface PageEntry {
  /** URL path without leading slash ('' for the French home page). */
  slug: string;
  meta: PageMeta;
  main: string;
}

const metas = import.meta.glob('/src/content/pages/**/*.json', { eager: true, query: '?raw', import: 'default' }) as Record<string, string>;
const mains = import.meta.glob('/src/content/pages/**/*.html', { eager: true, query: '?raw', import: 'default' }) as Record<string, string>;

const PREFIX = '/src/content/pages/';

export interface CmsPluginsConfig {
  tracking: {
    ga4Id: string;
    ga4PropertyId?: string;
    metaPixelId: string;
    tiktokPixelId: string;
    clarityId?: string;
    googleAdsId?: string;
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
  redirects: Array<{ from: string; to: string }>;
  maintenance: {
    enabled: boolean;
    title: string;
    message: string;
  };
}

interface CmsExportBundle {
  ok: boolean;
  site?: Partial<typeof SITE>;
  organization?: unknown;
  navigation?: {
    cta?: Dict['cta'];
    news?: Dict['news'];
    closing?: Dict['closing'];
    services?: Dict['services'];
    work?: Dict['work'];
    about?: Dict['about'];
    footer?: {
      groupLabel?: string;
      groupListLabel?: string;
      groupItems?: Dict['footer']['group']['items'];
      companyColumnLabel?: string;
      companyLinks?: Dict['footer']['columns'][1]['links'];
      studioLabel?: string;
      studioArea?: string;
      contactLabel?: string;
      cursor?: string;
      legal?: Dict['footer']['legal'];
      cookies?: string;
    };
  };
  plugins?: CmsPluginsConfig;
  pages: PageEntry[];
}

export async function loadCmsRedirects(): Promise<Array<{ from: string; to: string }>> {
  const bundle = await fetchCmsBundle();
  return bundle?.plugins?.redirects ?? [];
}

export async function loadCmsRuntime(lang: Lang): Promise<{
  site: typeof SITE;
  dict: Dict;
  studioArea: string;
  plugins: CmsPluginsConfig | null;
  cmsOrigin: string;
}> {
  const baseDict = DICT[lang];
  const cmsOrigin = (process.env.CMS_PUBLIC_URL || process.env.CMS_API_URL || '').trim().replace(/\/+$/, '');
  const bundle = await fetchCmsBundle();
  if (!bundle) {
    return { site: SITE, dict: baseDict, studioArea: 'Online, seluruh Indonesia', plugins: null, cmsOrigin };
  }

  const site = { ...SITE, ...(bundle.site || {}) } as typeof SITE;
  const plugins = bundle.plugins ?? null;
  const nav = bundle.navigation;
  if (!nav) {
    return { site, dict: baseDict, studioArea: 'Online, seluruh Indonesia', plugins, cmsOrigin };
  }

  const servicesBlock = nav.services ?? baseDict.services;
  const dict: Dict = {
    ...baseDict,
    cta: nav.cta ?? baseDict.cta,
    news: nav.news ?? baseDict.news,
    closing: nav.closing ?? baseDict.closing,
    services: servicesBlock,
    work: nav.work ?? baseDict.work,
    about: nav.about ?? baseDict.about,
    footer: {
      ...baseDict.footer,
      group: {
        ...baseDict.footer.group,
        label: nav.footer?.groupLabel ?? baseDict.footer.group.label,
        listLabel: nav.footer?.groupListLabel ?? baseDict.footer.group.listLabel,
        items: nav.footer?.groupItems ?? baseDict.footer.group.items,
      },
      columns: [
        { label: baseDict.footer.columns[0].label, links: servicesBlock.items },
        { label: nav.footer?.companyColumnLabel ?? baseDict.footer.columns[1].label, links: nav.footer?.companyLinks ?? baseDict.footer.columns[1].links },
      ],
      studioLabel: nav.footer?.studioLabel ?? baseDict.footer.studioLabel,
      contactLabel: nav.footer?.contactLabel ?? baseDict.footer.contactLabel,
      cursor: nav.footer?.cursor ?? baseDict.footer.cursor,
      legal: nav.footer?.legal ?? baseDict.footer.legal,
      cookies: nav.footer?.cookies ?? baseDict.footer.cookies,
    },
  };

  return {
    site,
    dict,
    studioArea: nav.footer?.studioArea || 'Online, seluruh Indonesia',
    plugins,
    cmsOrigin,
  };
}

let cachedBundle: CmsExportBundle | null | undefined;

async function fetchCmsBundle(): Promise<CmsExportBundle | null> {
  if (cachedBundle !== undefined) return cachedBundle;
  const cmsUrl = process.env.CMS_API_URL?.trim().replace(/\/+$/, '');
  if (!cmsUrl) {
    cachedBundle = null;
    return null;
  }

  try {
    const headers: Record<string, string> = {};
    if (process.env.CMS_API_KEY) {
      headers['X-API-Key'] = process.env.CMS_API_KEY;
    }
    const includeDrafts = process.env.CMS_INCLUDE_DRAFTS === '1' ? '?includeDrafts=1' : '';
    const res = await fetch(`${cmsUrl}/api/v1/export${includeDrafts}`, { headers });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as CmsExportBundle;
    if (!data?.ok || !Array.isArray(data.pages)) throw new Error('Invalid CMS export payload');
    cachedBundle = data;
    return cachedBundle;
  } catch (err) {
    console.warn(`[HCM] Gagal mengambil data dari CMS_API_URL (${cmsUrl}), fallback ke file lokal:`, err);
    cachedBundle = null;
    return null;
  }
}

export async function loadCmsOrganization(): Promise<string | null> {
  const bundle = await fetchCmsBundle();
  if (!bundle?.organization) return null;
  return JSON.stringify(bundle.organization, null, 1);
}

export async function loadPages(): Promise<PageEntry[]> {
  const bundle = await fetchCmsBundle();
  if (bundle && bundle.pages.length > 0) {
    return bundle.pages;
  }
  return Object.entries(metas).map(([file, raw]) => {
    const id = file.slice(PREFIX.length).replace(/\.json$/, '');
    return {
      slug: id === 'index' ? '' : id,
      meta: JSON.parse(fill(raw)) as PageMeta,
      main: fill(mains[`${PREFIX}${id}.html`]),
    };
  });
}
