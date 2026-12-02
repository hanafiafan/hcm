import type { APIRoute } from 'astro';
import { loadPages } from '../lib/pages';
import { fill } from '../lib/tokens';

const lastmod = new Date().toISOString().slice(0, 10);
const noindex = (robots?: string) => !!robots && /noindex/i.test(robots);

export const GET: APIRoute = async () => {
  const pages = await loadPages();
  const entries = pages
    .filter((p) => p.slug !== '404' && !noindex(p.meta.robots))
    .map((p) => ({ loc: p.meta.canonical, alternates: p.meta.alternates }))
    .sort((a, b) => (a.loc < b.loc ? -1 : 1));

  const urls = entries
    .map(
      ({ loc, alternates }) =>
        `  <url><loc>${loc}</loc><lastmod>${lastmod}</lastmod>${alternates
          .map((a) => `<xhtml:link rel="alternate" hreflang="${a.hreflang}" href="${a.href}"/>`)
          .join('')}</url>`,
    )
    .join('\n');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${urls}
</urlset>
`;
  return new Response(fill(xml), { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
};
