import type { APIRoute } from 'astro';
import { dbAll } from '../../../../lib/db';
import { verifyApiKeyHeader } from '../../../../lib/auth';
import { corsPreflight, jsonOk } from '../../../../lib/response';

export const OPTIONS: APIRoute = () => corsPreflight();

export const GET: APIRoute = async ({ request, url }) => {
  const includeDrafts = url.searchParams.get('includeDrafts') === '1' && (await verifyApiKeyHeader(request));
  const category = url.searchParams.get('category')?.trim();

  const conditions: string[] = [];
  const params: unknown[] = [];

  if (!includeDrafts) {
    conditions.push('status = ?');
    params.push('published');
  }
  if (category) {
    conditions.push('category = ?');
    params.push(category);
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = await dbAll<{
    slug: string;
    title: string;
    description: string;
    lang: string;
    category: string;
    status: string;
    updated_at: string;
  }>(
    `SELECT slug, title, description, lang, category, status, updated_at FROM pages ${where} ORDER BY slug ASC`,
    params,
  );

  return jsonOk(
    {
      ok: true,
      total: rows.length,
      pages: rows.map((r) => ({
        slug: r.slug,
        routeSlug: r.slug === 'index' ? '' : r.slug,
        title: r.title,
        description: r.description,
        lang: r.lang,
        category: r.category,
        status: r.status,
        updatedAt: r.updated_at,
      })),
    },
    200,
    true,
  );
};
