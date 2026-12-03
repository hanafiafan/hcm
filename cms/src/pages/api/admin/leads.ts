import type { APIRoute } from 'astro';
import { dbAll, dbRun } from '../../../lib/db';
import { canEditPages, getSessionUser, logActivity, verifySameOrigin } from '../../../lib/auth';
import { jsonErr, jsonOk } from '../../../lib/response';

export interface LeadRow {
  id: string;
  name: string;
  brand: string;
  contact: string;
  services: string;
  message: string;
  source_page: string;
  status: string;
  notes: string;
  created_at: string;
}

export const GET: APIRoute = async ({ cookies, url }) => {
  const user = await getSessionUser(cookies);
  if (!user) return jsonErr('Unauthorized', 401);
  if (!canEditPages(user)) return jsonErr('Forbidden', 403);

  const rows = await dbAll<LeadRow>('SELECT * FROM leads ORDER BY created_at DESC');

  if (url.searchParams.get('format') === 'csv') {
    const esc = (v: string) => `"${String(v || '').replace(/"/g, '""')}"`;
    const header = ['Tanggal', 'Nama', 'Brand', 'Kontak', 'Layanan', 'Pesan', 'Halaman Sumber', 'Status', 'Catatan'].join(',');
    const lines = rows.map((r) =>
      [r.created_at, r.name, r.brand, r.contact, r.services, r.message, r.source_page, r.status, r.notes].map(esc).join(','),
    );
    return new Response([header, ...lines].join('\r\n'), {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="hcm-leads-${new Date().toISOString().slice(0, 10)}.csv"`,
      },
    });
  }

  return jsonOk({ ok: true, leads: rows });
};

export const PUT: APIRoute = async ({ request, cookies }) => {
  const user = await getSessionUser(cookies);
  if (!user) return jsonErr('Unauthorized', 401);
  if (!verifySameOrigin(request)) return jsonErr('Origin tidak valid.', 403);
  if (!canEditPages(user)) return jsonErr('Forbidden', 403);

  const body = (await request.json()) as { id?: string; status?: string; notes?: string };
  if (!body.id) return jsonErr('ID lead wajib diisi.', 400);

  const status = ['baru', 'dihubungi', 'closing', 'arsip'].includes(body.status || '') ? body.status! : 'baru';
  const notes = String(body.notes || '');

  await dbRun('UPDATE leads SET status = ?, notes = ? WHERE id = ?', [status, notes, body.id]);
  await logActivity(user.email, 'update_lead', body.id, `Status: ${status}`);
  return jsonOk({ ok: true });
};

export const DELETE: APIRoute = async ({ request, cookies }) => {
  const user = await getSessionUser(cookies);
  if (!user) return jsonErr('Unauthorized', 401);
  if (!verifySameOrigin(request)) return jsonErr('Origin tidak valid.', 403);
  if (!canEditPages(user)) return jsonErr('Forbidden', 403);

  const body = (await request.json()) as { id?: string };
  if (!body.id) return jsonErr('ID lead wajib diisi.', 400);

  await dbRun('DELETE FROM leads WHERE id = ?', [body.id]);
  await logActivity(user.email, 'delete_lead', body.id, 'Menghapus lead');
  return jsonOk({ ok: true });
};
