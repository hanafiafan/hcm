import type { APIRoute } from 'astro';
import { dbGet, dbRun } from '../../../lib/db';
import { canEditPages, getSessionUser, logActivity, verifySameOrigin } from '../../../lib/auth';
import { jsonErr, jsonOk } from '../../../lib/response';

function isSafeWebhookUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      /^10\./.test(host) ||
      /^127\./.test(host) ||
      /^169\.254\./.test(host) ||
      /^192\.168\./.test(host) ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export const POST: APIRoute = async ({ request, cookies }) => {
  const user = await getSessionUser(cookies);
  if (!user) return jsonErr('Unauthorized', 401);
  if (!verifySameOrigin(request)) return jsonErr('Origin tidak valid.', 403);
  if (!canEditPages(user)) return jsonErr('Tidak memiliki izin mempublish website.', 403);

  const row = await dbGet<{ value_json: string }>('SELECT value_json FROM site_settings WHERE key = ?', ['webhook']);
  const cfg = row ? (JSON.parse(row.value_json) as { buildWebhookUrl?: string; buildWebhookSecret?: string }) : {};
  const url = cfg.buildWebhookUrl?.trim();

  if (!url) {
    return jsonErr('Build Webhook URL belum diatur. Silakan atur di menu Integrasi & API.', 400);
  }
  if (!isSafeWebhookUrl(url)) {
    return jsonErr('URL Build Webhook harus berupa alamat publik HTTPS/HTTP (bukan jaringan internal).', 400);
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
