import crypto from 'node:crypto';
import type { APIRoute } from 'astro';
import { forwardLeadConversion, recordAnalyticsEvent } from '../../../lib/analytics';
import { checkRateLimit, getClientIp } from '../../../lib/auth';
import { dbRun } from '../../../lib/db';
import { getPluginsConfig } from '../../../lib/plugins';
import { corsPreflight, jsonErr, jsonOk } from '../../../lib/response';
import { getSiteConfig } from '../../../lib/tokens';

export const OPTIONS: APIRoute = () => corsPreflight();

export const POST: APIRoute = async ({ request }) => {
  try {
    const ip = getClientIp(request);
    if (!checkRateLimit('leads', ip, 10, 600_000)) {
      return jsonErr('Terlalu banyak pengiriman formulir. Coba lagi beberapa menit lagi.', 429, true);
    }
    const body = (await request.json()) as {
      name?: string;
      brand?: string;
      contact?: string;
      services?: string;
      message?: string;
      sourcePage?: string;
    };

    const name = String(body.name || '').trim().slice(0, 140);
    const brand = String(body.brand || '').trim().slice(0, 140);
    const contact = String(body.contact || '').trim().slice(0, 140);
    const services = String(body.services || '').trim().slice(0, 300);
    const message = String(body.message || '').trim().slice(0, 2000);
    const sourcePage = String(body.sourcePage || 'kontak').trim().slice(0, 80);

    if (!name || !message) {
      return jsonErr('Nama dan pesan wajib diisi.', 400, true);
    }

    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    await dbRun(
      'INSERT INTO leads (id, name, brand, contact, services, message, source_page, status, notes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [id, name, brand, contact, services, message, sourcePage, 'baru', '', now],
    );

    await recordAnalyticsEvent({
      eventType: 'form_submit',
      path: `/${sourcePage}`,
      pageTitle: `Lead: ${brand || name}`,
      meta: { brand, services },
    });

    const [plugins, site] = await Promise.all([getPluginsConfig(), getSiteConfig()]);
    await forwardLeadConversion(plugins, site, { name, sourcePage });

    return jsonOk({ ok: true, id }, 201, true);
  } catch (err) {
    return jsonErr(err instanceof Error ? err.message : 'Gagal menyimpan pesan.', 500, true);
  }
};
