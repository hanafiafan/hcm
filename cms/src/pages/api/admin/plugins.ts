import type { APIRoute } from 'astro';
import { dbRun } from '../../../lib/db';
import { canManageSystem, getSessionUser, logActivity, verifySameOrigin } from '../../../lib/auth';
import { getPluginsConfig, type PluginsConfig } from '../../../lib/plugins';
import { jsonErr, jsonOk } from '../../../lib/response';

export const GET: APIRoute = async ({ cookies }) => {
  const user = await getSessionUser(cookies);
  if (!user) return jsonErr('Unauthorized', 401);
  const plugins = await getPluginsConfig();
  return jsonOk({ ok: true, plugins });
};

export const PUT: APIRoute = async ({ request, cookies }) => {
  const user = await getSessionUser(cookies);
  if (!user) return jsonErr('Unauthorized', 401);
  if (!verifySameOrigin(request)) return jsonErr('Origin tidak valid.', 403);
  if (!canManageSystem(user)) return jsonErr('Hanya Administrator yang dapat mengubah pengaturan Plugin.', 403);

  try {
    const body = (await request.json()) as Partial<PluginsConfig>;
    const current = await getPluginsConfig();
    const next: PluginsConfig = {
      tracking: { ...current.tracking, ...(body.tracking || {}) },
      promoBar: { ...current.promoBar, ...(body.promoBar || {}) },
      floatingWa: { ...current.floatingWa, ...(body.floatingWa || {}) },
      redirects: Array.isArray(body.redirects)
        ? body.redirects
            .map((r) => ({
              from: String(r.from || '').trim().replace(/^\/+/, ''),
              to: String(r.to || '').trim(),
            }))
            .filter((r) => r.from && r.to)
        : current.redirects,
      maintenance: { ...current.maintenance, ...(body.maintenance || {}) },
    };

    const now = new Date().toISOString();
    await dbRun(
      'INSERT INTO site_settings (key, value_json, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at',
      ['plugins', JSON.stringify(next, null, 2), now],
    );
    await logActivity(user.email, 'update_plugins', 'plugins', 'Memperbarui plugin & fitur website');
    return jsonOk({ ok: true, plugins: next });
  } catch (err) {
    return jsonErr(err instanceof Error ? err.message : 'Gagal menyimpan pengaturan plugin.', 400);
  }
};
