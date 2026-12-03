import type { APIRoute } from 'astro';
import { canEditPages, canManageSystem, getSessionUser, verifySameOrigin } from '../../../lib/auth';
import { fetchExternalInsights, queryAnalyticsReport, recordAnalyticsEvent } from '../../../lib/analytics';
import { dbRun } from '../../../lib/db';
import { getPluginsConfig } from '../../../lib/plugins';
import { jsonErr, jsonOk } from '../../../lib/response';
import { getSiteConfig } from '../../../lib/tokens';

export const GET: APIRoute = async ({ cookies, url }) => {
  const user = await getSessionUser(cookies);
  if (!user) return jsonErr('Unauthorized', 401);
  if (!canEditPages(user)) return jsonErr('Forbidden', 403);

  const days = Number(url.searchParams.get('days') || '7');
  const report = await queryAnalyticsReport(Number.isFinite(days) ? days : 7);
  const plugins = await getPluginsConfig();
  const site = await getSiteConfig();
  const external = await fetchExternalInsights(plugins, site, Number.isFinite(days) ? days : 7);

  return jsonOk({ ok: true, report, external });
};

export const POST: APIRoute = async ({ request, cookies }) => {
  const user = await getSessionUser(cookies);
  if (!user) return jsonErr('Unauthorized', 401);
  if (!verifySameOrigin(request)) return jsonErr('Origin tidak valid.', 403);
  if (!canEditPages(user)) return jsonErr('Forbidden', 403);

  const body = (await request.json().catch(() => ({}))) as { action?: string };

  if (body.action === 'clear') {
    if (!canManageSystem(user)) return jsonErr('Hanya Administrator yang dapat mereset data analitik.', 403);
    await dbRun('DELETE FROM analytics_events');
    return jsonOk({ ok: true });
  }

  // Record a realistic sample session for testing dashboard charts & funnel
  const sid = 'sim-' + Date.now().toString(36);
  const paths = ['/', '/layanan-marketplace-ads', '/portofolio', '/bedah-brand', '/kontak'];
  const pickedPath = paths[Math.floor(Math.random() * paths.length)];
  const sources = ['Google Search', 'Instagram', 'TikTok', ''];
  const src = sources[Math.floor(Math.random() * sources.length)];
  const devices = ['mobile', 'mobile', 'desktop'];
  const dev = devices[Math.floor(Math.random() * devices.length)];

  await recordAnalyticsEvent({
    eventType: 'pageview',
    path: pickedPath,
    pageTitle: `HCM | ${pickedPath}`,
    utmSource: src,
    device: dev,
    browser: 'Chrome',
    sessionId: sid,
  });

  if (Math.random() > 0.4) {
    await recordAnalyticsEvent({
      eventType: 'wa_click',
      path: pickedPath,
      utmSource: src,
      device: dev,
      browser: 'Chrome',
      sessionId: sid,
      meta: { label: 'Tombol WA' },
    });
  }

  return jsonOk({ ok: true, sessionId: sid });
};
