import type { APIRoute } from 'astro';
import { recordAnalyticsEvent } from '../../../lib/analytics';
import { corsPreflight, jsonErr, jsonOk } from '../../../lib/response';

export const OPTIONS: APIRoute = () => corsPreflight();

const ALLOWED_TYPES = new Set(['pageview', 'wa_click', 'cta_click', 'form_submit']);

export const POST: APIRoute = async ({ request }) => {
  try {
    const raw = await request.text();
    const body = (raw ? JSON.parse(raw) : {}) as {
      eventType?: string;
      path?: string;
      pageTitle?: string;
      referrer?: string;
      utmSource?: string;
      utmMedium?: string;
      utmCampaign?: string;
      device?: string;
      browser?: string;
      sessionId?: string;
      meta?: Record<string, unknown>;
    };

    const eventType = String(body.eventType || 'pageview');
    if (!ALLOWED_TYPES.has(eventType)) {
      return jsonErr('Tipe event tidak dikenal.', 400, true);
    }

    await recordAnalyticsEvent({
      eventType,
      path: String(body.path || '/'),
      pageTitle: String(body.pageTitle || ''),
      referrer: String(body.referrer || ''),
      utmSource: String(body.utmSource || ''),
      utmMedium: String(body.utmMedium || ''),
      utmCampaign: String(body.utmCampaign || ''),
      device: String(body.device || 'desktop'),
      browser: String(body.browser || ''),
      sessionId: String(body.sessionId || ''),
      meta: body.meta,
    });

    return jsonOk({ ok: true }, 201, true);
  } catch (err) {
    return jsonErr(err instanceof Error ? err.message : 'Gagal merekam event.', 400, true);
  }
};
