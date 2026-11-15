import { fill } from './tokens';
import type { Lang } from '../i18n';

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

export function loadPages(): PageEntry[] {
  return Object.entries(metas).map(([file, raw]) => {
    const id = file.slice(PREFIX.length).replace(/\.json$/, '');
    return {
      slug: id === 'index' ? '' : id,
      meta: JSON.parse(fill(raw)) as PageMeta,
      main: fill(mains[`${PREFIX}${id}.html`]),
    };
  });
}
