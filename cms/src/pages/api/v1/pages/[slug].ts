import type { APIRoute } from 'astro';
import { dbGet } from '../../../../lib/db';
import { verifyApiKeyHeader } from '../../../../lib/auth';
import { corsPreflight, jsonErr, jsonOk } from '../../../../lib/response';
import { fillTokens, getSiteConfig } from '../../../../lib/tokens';

export const OPTIONS: APIRoute = () => corsPreflight();

export const GET: APIRoute = async ({ params, request, url }) => {
  const slugParam = (params.slug || 'index').replace(/^\/+|\/+$/g, '');
  const includeDrafts = url.searchParams.get('includeDrafts') === '1' && (await verifyApiKeyHeader(request));
  const rawMode = url.searchParams.get('raw') === '1';

  const row = await dbGet<{
    slug: string;
    title: string;
    description: string;
    lang: string;
    category: string;
    status: string;
    meta_json: string;
    html_content: string;
    updated_at: string;
  }>('SELECT * FROM pages WHERE slug = ?', [slugParam]);

  if (!row || (row.status !== 'published' && !includeDrafts)) {
    return jsonErr('Halaman tidak ditemukan', 404, true);
  }

  const site = await getSiteConfig();
  const metaText = rawMode ? row.meta_json : fillTokens(row.meta_json, site);
  const mainText = rawMode ? row.html_content : fillTokens(row.html_content, site);

  return jsonOk(
    {
      ok: true,
      slug: row.slug,
      routeSlug: row.slug === 'index' ? '' : row.slug,
      title: row.title,
      description: row.description,
      category: row.category,
      status: row.status,
      updatedAt: row.updated_at,
      meta: JSON.parse(metaText),
      main: mainText,
    },
    200,
    true,
  );
};
