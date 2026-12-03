import type { APIRoute } from 'astro';
import { dbGet } from '../../../lib/db';
import { getNavigationConfig } from '../../../lib/navigation';
import { getPublicPluginsConfig } from '../../../lib/plugins';
import { corsPreflight, jsonOk } from '../../../lib/response';
import { fillTokens, getSiteConfig } from '../../../lib/tokens';

export const OPTIONS: APIRoute = () => corsPreflight();

export const GET: APIRoute = async ({ url }) => {
  const site = await getSiteConfig();
  const navigation = await getNavigationConfig();
  const plugins = await getPublicPluginsConfig();
  const rawMode = url.searchParams.get('raw') === '1';
  const orgRow = await dbGet<{ value_json: string }>('SELECT value_json FROM site_settings WHERE key = ?', ['organization']);
  let organization: unknown = {};
  if (orgRow) {
    const str = rawMode ? orgRow.value_json : fillTokens(orgRow.value_json, site);
    try {
      organization = JSON.parse(str);
    } catch {
      organization = str;
    }
  }
  return jsonOk({ ok: true, site, organization, navigation, plugins }, 200, true);
};
