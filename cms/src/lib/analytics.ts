import crypto from 'node:crypto';
import { dbAll, dbRun } from './db.ts';
import type { PluginsConfig } from './plugins.ts';
import type { SiteConfig } from './seed.ts';

export interface AnalyticsEventInput {
  eventType: string;
  path: string;
  pageTitle?: string;
  referrer?: string;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  device?: string;
  browser?: string;
  sessionId?: string;
  meta?: Record<string, unknown>;
}

export interface DailyPoint {
  date: string;
  pageviews: number;
  sessions: number;
  conversions: number;
}

export interface AnalyticsReport {
  days: number;
  summary: {
    totalPageviews: number;
    uniqueVisitors: number;
    waClicks: number;
    ctaClicks: number;
    formSubmits: number;
    totalConversions: number;
    conversionRate: number;
    leadsInInbox: number;
  };
  dailySeries: DailyPoint[];
  topPages: Array<{ path: string; views: number; conversions: number; rate: number }>;
  sources: Array<{ source: string; visits: number; conversions: number }>;
  devices: Array<{ device: string; count: number; pct: number }>;
  browsers: Array<{ browser: string; count: number }>;
  recentEvents: Array<{
    id: string;
    event_type: string;
    path: string;
    page_title: string;
    utm_source: string;
    referrer: string;
    device: string;
    browser: string;
    created_at: string;
  }>;
}

export interface ExternalPlatformStatus {
  ga4: {
    configured: boolean;
    connected: boolean;
    measurementId: string;
    propertyId: string;
    error?: string;
    metrics?: {
      activeUsers: number;
      sessions: number;
      screenPageViews: number;
      avgSessionDurationSec: number;
      topSources: Array<{ channel: string; sessions: number }>;
    };
  };
  meta: {
    configured: boolean;
    connected: boolean;
    pixelId: string;
    pixelName?: string;
    lastFiredTime?: string;
    error?: string;
    dailyStats?: Array<{ date: string; count: number }>;
  };
  tiktok: {
    configured: boolean;
    capiReady: boolean;
    pixelId: string;
  };
  clarity: { configured: boolean; projectId: string };
  gtm: { configured: boolean; gtmId: string };
  googleAds: { configured: boolean; adsId: string };
}

export async function recordAnalyticsEvent(ev: AnalyticsEventInput): Promise<void> {
  await dbRun(
    `INSERT INTO analytics_events
      (id, event_type, path, page_title, referrer, utm_source, utm_medium, utm_campaign, device, browser, session_id, meta_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      crypto.randomUUID(),
      ev.eventType.slice(0, 40),
      (ev.path || '/').slice(0, 240),
      (ev.pageTitle || '').slice(0, 200),
      (ev.referrer || '').slice(0, 300),
      (ev.utmSource || '').slice(0, 80),
      (ev.utmMedium || '').slice(0, 80),
      (ev.utmCampaign || '').slice(0, 120),
      (ev.device || 'desktop').slice(0, 20),
      (ev.browser || '').slice(0, 40),
      (ev.sessionId || '').slice(0, 80),
      JSON.stringify(ev.meta || {}),
      new Date().toISOString(),
    ],
  );
}

function extractSourceLabel(utmSource: string, referrer: string): string {
  if (utmSource.trim()) return utmSource.trim();
  if (!referrer.trim()) return 'Langsung (Direct)';
  try {
    const host = new URL(referrer).hostname.replace(/^www\./, '');
    if (host.includes('google')) return 'Google Search';
    if (host.includes('instagram')) return 'Instagram';
    if (host.includes('tiktok')) return 'TikTok';
    if (host.includes('facebook') || host.includes('fb.')) return 'Facebook';
    if (host.includes('shopee')) return 'Shopee';
    return host || 'Referral';
  } catch {
    return 'Referral';
  }
}

export async function queryAnalyticsReport(days = 7): Promise<AnalyticsReport> {
  const safeDays = Math.min(90, Math.max(1, days));
  const since = new Date(Date.now() - safeDays * 86400_000).toISOString();

  const rows = await dbAll<{
    id: string;
    event_type: string;
    path: string;
    page_title: string;
    referrer: string;
    utm_source: string;
    device: string;
    browser: string;
    session_id: string;
    created_at: string;
  }>('SELECT id, event_type, path, page_title, referrer, utm_source, device, browser, session_id, created_at FROM analytics_events WHERE created_at >= ? ORDER BY created_at DESC', [since]);

  const leadsRows = await dbAll<{ id: string }>('SELECT id FROM leads WHERE created_at >= ?', [since]);

  // Build daily buckets for every day in range
  const dailyMap = new Map<string, { pageviews: number; sessions: Set<string>; conversions: number }>();
  for (let i = safeDays - 1; i >= 0; i--) {
    const d = new Date(Date.now() - i * 86400_000).toISOString().slice(0, 10);
    dailyMap.set(d, { pageviews: 0, sessions: new Set(), conversions: 0 });
  }

  const uniqueSessions = new Set<string>();
  const pageMap = new Map<string, { views: number; conversions: number }>();
  const sourceMap = new Map<string, { visits: number; conversions: number }>();
  const deviceMap = new Map<string, number>();
  const browserMap = new Map<string, number>();

  let totalPageviews = 0;
  let waClicks = 0;
  let ctaClicks = 0;
  let formSubmits = 0;

  for (const r of rows) {
    const dayKey = r.created_at.slice(0, 10);
    const bucket = dailyMap.get(dayKey);
    const sid = r.session_id || r.id;
    const isConv = r.event_type === 'wa_click' || r.event_type === 'cta_click' || r.event_type === 'form_submit';

    if (r.event_type === 'pageview') {
      totalPageviews++;
      uniqueSessions.add(sid);
      if (bucket) {
        bucket.pageviews++;
        bucket.sessions.add(sid);
      }

      const pStat = pageMap.get(r.path) || { views: 0, conversions: 0 };
      pStat.views++;
      pageMap.set(r.path, pStat);

      const srcLabel = extractSourceLabel(r.utm_source, r.referrer);
      const sStat = sourceMap.get(srcLabel) || { visits: 0, conversions: 0 };
      sStat.visits++;
      sourceMap.set(srcLabel, sStat);

      const dev = r.device || 'desktop';
      deviceMap.set(dev, (deviceMap.get(dev) || 0) + 1);
      if (r.browser) browserMap.set(r.browser, (browserMap.get(r.browser) || 0) + 1);
    } else if (isConv) {
      if (r.event_type === 'wa_click') waClicks++;
      if (r.event_type === 'cta_click') ctaClicks++;
      if (r.event_type === 'form_submit') formSubmits++;
      if (bucket) bucket.conversions++;

      const pStat = pageMap.get(r.path) || { views: 0, conversions: 0 };
      pStat.conversions++;
      pageMap.set(r.path, pStat);

      const srcLabel = extractSourceLabel(r.utm_source, r.referrer);
      const sStat = sourceMap.get(srcLabel) || { visits: 0, conversions: 0 };
      sStat.conversions++;
      sourceMap.set(srcLabel, sStat);
    }
  }

  const totalConversions = waClicks + ctaClicks + formSubmits;
  const uniqueVisitors = uniqueSessions.size;
  const conversionRate = uniqueVisitors > 0 ? Number(((totalConversions / uniqueVisitors) * 100).toFixed(1)) : 0;

  const dailySeries: DailyPoint[] = Array.from(dailyMap.entries()).map(([date, v]) => ({
    date,
    pageviews: v.pageviews,
    sessions: v.sessions.size,
    conversions: v.conversions,
  }));

  const topPages = Array.from(pageMap.entries())
    .map(([p, v]) => ({
      path: p,
      views: v.views,
      conversions: v.conversions,
      rate: v.views > 0 ? Number(((v.conversions / v.views) * 100).toFixed(1)) : 0,
    }))
    .sort((a, b) => b.views - a.views)
    .slice(0, 12);

  const sources = Array.from(sourceMap.entries())
    .map(([source, v]) => ({ source, visits: v.visits, conversions: v.conversions }))
    .sort((a, b) => b.visits - a.visits)
    .slice(0, 10);

  const totalDev = Array.from(deviceMap.values()).reduce((a, b) => a + b, 0) || 1;
  const devices = ['mobile', 'desktop', 'tablet'].map((d) => {
    const c = deviceMap.get(d) || 0;
    return { device: d, count: c, pct: Math.round((c / totalDev) * 100) };
  });

  const browsers = Array.from(browserMap.entries())
    .map(([browser, count]) => ({ browser, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 6);

  return {
    days: safeDays,
    summary: {
      totalPageviews,
      uniqueVisitors,
      waClicks,
      ctaClicks,
      formSubmits,
      totalConversions,
      conversionRate,
      leadsInInbox: leadsRows.length,
    },
    dailySeries,
    topPages,
    sources,
    devices,
    browsers,
    recentEvents: rows.slice(0, 20),
  };
}

/** Mint Google OAuth access token from a Service Account JSON using built-in Node crypto */
async function getGoogleAccessToken(saJsonRaw: string): Promise<string> {
  const sa = JSON.parse(saJsonRaw) as { client_email?: string; private_key?: string; token_uri?: string };
  if (!sa.client_email || !sa.private_key) throw new Error('JSON Service Account tidak lengkap.');

  const tokenEndpoint = 'https://oauth2.googleapis.com/token';
  if (sa.token_uri && sa.token_uri !== tokenEndpoint) {
    throw new Error('token_uri Service Account harus menggunakan https://oauth2.googleapis.com/token');
  }

  const now = Math.floor(Date.now() / 1000);
  const b64 = (obj: unknown) => Buffer.from(JSON.stringify(obj)).toString('base64url');
  const header = b64({ alg: 'RS256', typ: 'JWT' });
  const claim = b64({
    iss: sa.client_email,
    scope: 'https://www.googleapis.com/auth/analytics.readonly',
    aud: tokenEndpoint,
    exp: now + 3600,
    iat: now,
  });

  const signer = crypto.createSign('RSA-SHA256');
  signer.update(`${header}.${claim}`);
  const sig = signer.sign(sa.private_key, 'base64url');

  const res = await fetch(tokenEndpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: `${header}.${claim}.${sig}`,
    }),
  });
  const data = (await res.json()) as { access_token?: string; error_description?: string };
  if (!res.ok || !data.access_token) throw new Error(data.error_description || 'Gagal otorisasi Google Service Account.');
  return data.access_token;
}

export async function fetchExternalInsights(plugins: PluginsConfig, site: SiteConfig, days = 7): Promise<ExternalPlatformStatus> {
  const tr = plugins.tracking;
  const status: ExternalPlatformStatus = {
    ga4: {
      configured: Boolean(tr.ga4Id),
      connected: false,
      measurementId: tr.ga4Id,
      propertyId: tr.ga4PropertyId || '',
    },
    meta: {
      configured: Boolean(tr.metaPixelId),
      connected: false,
      pixelId: tr.metaPixelId,
    },
    tiktok: {
      configured: Boolean(tr.tiktokPixelId),
      capiReady: Boolean(tr.tiktokPixelId && tr.tiktokAccessToken),
      pixelId: tr.tiktokPixelId,
    },
    clarity: { configured: Boolean(tr.clarityId), projectId: tr.clarityId || '' },
    gtm: { configured: Boolean(site.gtmId), gtmId: site.gtmId || '' },
    googleAds: { configured: Boolean(tr.googleAdsId), adsId: tr.googleAdsId || '' },
  };

  // Pull GA4 Data API if Property ID & Service Account JSON are provided
  if (tr.ga4PropertyId && tr.ga4ServiceAccountJson) {
    try {
      const token = await getGoogleAccessToken(tr.ga4ServiceAccountJson);
      const res = await fetch(`https://analyticsdata.googleapis.com/v1beta/properties/${encodeURIComponent(tr.ga4PropertyId)}:runReport`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          dateRanges: [{ startDate: `${days}daysAgo`, endDate: 'today' }],
          metrics: [
            { name: 'activeUsers' },
            { name: 'sessions' },
            { name: 'screenPageViews' },
            { name: 'averageSessionDuration' },
          ],
        }),
      });
      const data = (await res.json()) as {
        rows?: Array<{ metricValues?: Array<{ value?: string }> }>;
        error?: { message?: string };
      };
      if (!res.ok) throw new Error(data.error?.message || `HTTP ${res.status}`);
      const vals = data.rows?.[0]?.metricValues || [];
      status.ga4.connected = true;
      status.ga4.metrics = {
        activeUsers: Number(vals[0]?.value || 0),
        sessions: Number(vals[1]?.value || 0),
        screenPageViews: Number(vals[2]?.value || 0),
        avgSessionDurationSec: Math.round(Number(vals[3]?.value || 0)),
        topSources: [],
      };
    } catch (err) {
      status.ga4.error = err instanceof Error ? err.message : 'Gagal menarik data GA4.';
    }
  }

  // Pull Meta Pixel Graph API if Pixel ID & Access Token are provided
  if (tr.metaPixelId && tr.metaAccessToken) {
    try {
      const url = `https://graph.facebook.com/v21.0/${encodeURIComponent(tr.metaPixelId)}?fields=name,last_fired_time&access_token=${encodeURIComponent(tr.metaAccessToken)}`;
      const res = await fetch(url);
      const data = (await res.json()) as { name?: string; last_fired_time?: string; error?: { message?: string } };
      if (!res.ok || data.error) throw new Error(data.error?.message || `HTTP ${res.status}`);
      status.meta.connected = true;
      status.meta.pixelName = data.name || tr.metaPixelId;
      status.meta.lastFiredTime = data.last_fired_time || '';
    } catch (err) {
      status.meta.error = err instanceof Error ? err.message : 'Gagal terhubung ke Meta Pixel API.';
    }
  }

  return status;
}

/** Sends server-side Lead conversions to Meta CAPI & TikTok Events API when tokens are set */
export async function forwardLeadConversion(
  plugins: PluginsConfig,
  site: SiteConfig,
  lead: { name: string; sourcePage: string },
): Promise<void> {
  const tr = plugins.tracking;
  const nowSec = Math.floor(Date.now() / 1000);

  if (tr.metaPixelId && tr.metaAccessToken) {
    fetch(`https://graph.facebook.com/v21.0/${encodeURIComponent(tr.metaPixelId)}/events?access_token=${encodeURIComponent(tr.metaAccessToken)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        data: [
          {
            event_name: 'Lead',
            event_time: nowSec,
            action_source: 'website',
            event_source_url: `${site.origin}/${lead.sourcePage}`,
            user_data: { fn: [crypto.createHash('sha256').update(lead.name.toLowerCase()).digest('hex')] },
          },
        ],
      }),
    }).catch(() => {});
  }

  if (tr.tiktokPixelId && tr.tiktokAccessToken) {
    fetch('https://business-api.tiktok.com/open_api/v1.3/event/track/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Access-Token': tr.tiktokAccessToken },
      body: JSON.stringify({
        event_source: 'web',
        event_source_id: tr.tiktokPixelId,
        data: [
          {
            event: 'SubmitForm',
            event_time: nowSec,
            page: { url: `${site.origin}/${lead.sourcePage}` },
          },
        ],
      }),
    }).catch(() => {});
  }
}
