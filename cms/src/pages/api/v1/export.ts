import type { APIRoute } from 'astro';
import { dbAll, dbGet } from '../../../lib/db';
import { verifyApiKeyHeader } from '../../../lib/auth';
import { getNavigationConfig } from '../../../lib/navigation';
import { getPublicPluginsConfig } from '../../../lib/plugins';
import { corsPreflight, jsonOk } from '../../../lib/response';
import { fillTokens, getSiteConfig } from '../../../lib/tokens';

export const OPTIONS: APIRoute = () => corsPreflight();

export const GET: APIRoute = async ({ request, url }) => {
  const includeDrafts = url.searchParams.get('includeDrafts') === '1' && (await verifyApiKeyHeader(request));
  const rawMode = url.searchParams.get('raw') === '1';

  const site = await getSiteConfig();
  const navigation = await getNavigationConfig();
  const plugins = await getPublicPluginsConfig();
  const orgRow = await dbGet<{ value_json: string }>('SELECT value_json FROM site_settings WHERE key = ?', ['organization']);
  const organization = orgRow
    ? JSON.parse(rawMode ? orgRow.value_json : fillTokens(orgRow.value_json, site))
    : {};

  const rows = await dbAll<{
    slug: string;
    status: string;
    meta_json: string;
    html_content: string;
    updated_at: string;
  }>(
    includeDrafts
      ? 'SELECT slug, status, meta_json, html_content, updated_at FROM pages ORDER BY slug ASC'
      : 'SELECT slug, status, meta_json, html_content, updated_at FROM pages WHERE status = ? ORDER BY slug ASC',
    includeDrafts ? [] : ['published'],
  );

  const pages = rows.map((r) => ({
    slug: r.slug === 'index' ? '' : r.slug,
    id: r.slug,
    status: r.status,
    updatedAt: r.updated_at,
    meta: JSON.parse(rawMode ? r.meta_json : fillTokens(r.meta_json, site)),
    main: rawMode ? r.html_content : fillTokens(r.html_content, site),
  }));

  return jsonOk({ ok: true, site, organization, navigation, plugins, pages }, 200, true);
};
