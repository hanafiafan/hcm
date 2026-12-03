import type { APIRoute } from 'astro';
import { recordAnalyticsEvent } from '../../../lib/analytics';
import { checkRateLimit, getClientIp } from '../../../lib/auth';
import { corsPreflight, jsonErr, jsonOk } from '../../../lib/response';

export const OPTIONS: APIRoute = () => corsPreflight();

const ALLOWED_TYPES = new Set(['pageview', 'wa_click', 'cta_click', 'form_submit']);

function parseUa(ua: string): { device: string; browser: string } {
  const s = ua.toLowerCase();
  const device = /ipad|tablet|(android(?!.*mobile))/.test(s)
    ? 'tablet'
    : /mobile|iphone|ipod|android/.test(s)
      ? 'mobile'
      : 'desktop';
  let browser = 'Lainnya';
  if (/tiktok|bytedance|musical_ly/.test(s)) browser = 'TikTok App';
  else if (/instagram/.test(s)) browser = 'Instagram App';
  else if (/edg\//.test(s)) browser = 'Edge';
  else if (/opr\/|opera/.test(s)) browser = 'Opera';
  else if (/chrome|crios/.test(s)) browser = 'Chrome';
  else if (/firefox|fxios/.test(s)) browser = 'Firefox';
  else if (/safari/.test(s)) browser = 'Safari';
  return { device, browser };
}

export const POST: APIRoute = async ({ request }) => {
  try {
    const ip = getClientIp(request);
    if (!checkRateLimit('track', ip, 120, 60_000)) {
      return jsonErr('Terlalu banyak permintaan.', 429, true);
    }

    const raw = await request.text();
    if (raw.length > 8192) {
      return jsonErr('Payload terlalu besar.', 413, true);
    }

    const body = (raw ? JSON.parse(raw) : {}) as {
      eventType?: string;
      path?: string;
      pageTitle?: string;
      title?: string;
      label?: string;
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

    const parsedUa = parseUa(request.headers.get('user-agent') || '');
    const metaObj = body.meta && typeof body.meta === 'object' ? { ...body.meta } : {};
    if (body.label && typeof body.label === 'string') {
      metaObj.label = body.label.slice(0, 120);
    }

    await recordAnalyticsEvent({
      eventType,
      path: String(body.path || '/'),
      pageTitle: String(body.pageTitle || body.title || ''),
      referrer: String(body.referrer || ''),
      utmSource: String(body.utmSource || ''),
      utmMedium: String(body.utmMedium || ''),
      utmCampaign: String(body.utmCampaign || ''),
      device: String(body.device || parsedUa.device),
      browser: String(body.browser || parsedUa.browser),
      sessionId: String(body.sessionId || ''),
      meta: metaObj,
    });

    return jsonOk({ ok: true }, 201, true);
  } catch (err) {
    return jsonErr(err instanceof Error ? err.message : 'Gagal merekam event.', 400, true);
  }
};
