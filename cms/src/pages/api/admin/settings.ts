import type { APIRoute } from 'astro';
import { dbRun } from '../../../lib/db';
import { canEditPages, canManageSystem, getSessionUser, logActivity, verifySameOrigin } from '../../../lib/auth';
import { jsonErr, jsonOk } from '../../../lib/response';

export const PUT: APIRoute = async ({ request, cookies }) => {
  const user = await getSessionUser(cookies);
  if (!user) return jsonErr('Unauthorized', 401);
  if (!verifySameOrigin(request)) return jsonErr('Origin tidak valid.', 403);

  try {
    const body = (await request.json()) as {
      site?: Record<string, unknown>;
      organization?: string;
      navigation?: Record<string, unknown>;
      webhook?: { buildWebhookUrl?: string; buildWebhookSecret?: string };
    };
    const now = new Date().toISOString();

    if ((body.site || typeof body.organization === 'string' || body.webhook) && !canManageSystem(user)) {
      return jsonErr('Hanya Administrator yang dapat mengubah pengaturan sistem.', 403);
    }
    if (body.navigation && !canEditPages(user)) {
      return jsonErr('Anda tidak memiliki izin mengubah navigasi.', 403);
    }

    if (body.site) {
      await dbRun(
        'UPDATE site_settings SET value_json = ?, updated_at = ? WHERE key = ?',
        [JSON.stringify(body.site, null, 2), now, 'site'],
      );
      await logActivity(user.email, 'update_settings', 'site', 'Memperbarui konfigurasi brand/domain');
    }

    if (body.navigation) {
      await dbRun(
        'INSERT INTO site_settings (key, value_json, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at',
        ['navigation', JSON.stringify(body.navigation, null, 2), now],
      );
      await logActivity(user.email, 'update_settings', 'navigation', 'Memperbarui menu navigasi, closing CTA & footer');
    }

    if (typeof body.organization === 'string') {
      JSON.parse(body.organization); // validate JSON
      await dbRun(
        'UPDATE site_settings SET value_json = ?, updated_at = ? WHERE key = ?',
        [body.organization, now, 'organization'],
      );
      await logActivity(user.email, 'update_settings', 'organization', 'Memperbarui JSON-LD Organisasi');
    }

    if (body.webhook) {
      await dbRun(
        'UPDATE site_settings SET value_json = ?, updated_at = ? WHERE key = ?',
        [
          JSON.stringify({
            buildWebhookUrl: (body.webhook.buildWebhookUrl || '').trim(),
            buildWebhookSecret: (body.webhook.buildWebhookSecret || '').trim(),
            lastTriggeredAt: '',
            lastStatus: '',
          }),
          now,
          'webhook',
        ],
      );
      await logActivity(user.email, 'update_settings', 'webhook', 'Memperbarui konfigurasi Build Webhook');
    }

    return jsonOk({ ok: true, updatedAt: now });
  } catch (err) {
    return jsonErr(err instanceof Error ? err.message : 'Data pengaturan tidak valid.', 400);
  }
};
