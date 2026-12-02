import type { APIRoute } from 'astro';
import { dbGet, dbRun } from '../../../lib/db';
import { getSessionUser, logActivity } from '../../../lib/auth';
import { jsonErr, jsonOk } from '../../../lib/response';

export const POST: APIRoute = async ({ cookies }) => {
  const user = await getSessionUser(cookies);
  if (!user) return jsonErr('Unauthorized', 401);

  const row = await dbGet<{ value_json: string }>('SELECT value_json FROM site_settings WHERE key = ?', ['webhook']);
  const cfg = row ? (JSON.parse(row.value_json) as { buildWebhookUrl?: string; buildWebhookSecret?: string }) : {};
  const url = cfg.buildWebhookUrl?.trim();

  if (!url) {
    return jsonErr('Build Webhook URL belum diatur. Silakan atur di menu Integrasi & API.', 400);
  }

  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (cfg.buildWebhookSecret) {
      headers['Authorization'] = `Bearer ${cfg.buildWebhookSecret}`;
      headers['X-Webhook-Secret'] = cfg.buildWebhookSecret;
    }

    const res = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify({ event: 'cms.publish', triggeredBy: user.email, timestamp: new Date().toISOString() }),
    });

    const now = new Date().toISOString();
    const statusText = `HTTP ${res.status} ${res.statusText}`;
    await dbRun(
      'UPDATE site_settings SET value_json = ?, updated_at = ? WHERE key = ?',
      [JSON.stringify({ ...cfg, lastTriggeredAt: now, lastStatus: statusText }), now, 'webhook'],
    );
    await logActivity(user.email, 'trigger_publish', url, statusText);

    if (!res.ok) {
      return jsonErr(`Webhook merespons ${statusText}`, 502);
    }
    return jsonOk({ ok: true, status: statusText, triggeredAt: now });
  } catch (err) {
    return jsonErr(err instanceof Error ? err.message : 'Gagal menghubungi Build Webhook.', 502);
  }
};
