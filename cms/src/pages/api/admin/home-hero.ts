import crypto from 'node:crypto';
import type { APIRoute } from 'astro';
import { dbGet, dbRun } from '../../../lib/db';
import { canEditPages, getSessionUser, logActivity, verifySameOrigin } from '../../../lib/auth';
import { applyHomeHero, extractHomeHero, type HomeHeroData } from '../../../lib/home-hero';
import { jsonErr, jsonOk } from '../../../lib/response';

export const GET: APIRoute = async ({ cookies }) => {
  const user = await getSessionUser(cookies);
  if (!user) return jsonErr('Unauthorized', 401);
  const row = await dbGet<{ html_content: string }>("SELECT html_content FROM pages WHERE slug = 'index'");
  if (!row) return jsonErr('Beranda tidak ditemukan', 404);
  return jsonOk({ ok: true, data: extractHomeHero(row.html_content) });
};

export const PUT: APIRoute = async ({ request, cookies }) => {
  const user = await getSessionUser(cookies);
  if (!user) return jsonErr('Unauthorized', 401);
  if (!verifySameOrigin(request)) return jsonErr('Origin tidak valid.', 403);
  if (!canEditPages(user)) return jsonErr('Tidak memiliki izin.', 403);

  try {
    const body = (await request.json()) as HomeHeroData;
    const row = await dbGet<{ title: string; description: string; meta_json: string; html_content: string }>(
      "SELECT title, description, meta_json, html_content FROM pages WHERE slug = 'index'",
    );
    if (!row) return jsonErr('Beranda tidak ditemukan', 404);

    const now = new Date().toISOString();
    await dbRun(
      'INSERT INTO page_revisions (id, slug, title, description, meta_json, html_content, created_at, created_by, note) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [crypto.randomUUID(), 'index', row.title, row.description, row.meta_json, row.html_content, now, user.email, 'Update Hero & Statistik Beranda'],
    );

    const nextHtml = applyHomeHero(row.html_content, body);
    await dbRun(
      "UPDATE pages SET html_content = ?, updated_at = ?, updated_by = ? WHERE slug = 'index'",
      [nextHtml, now, user.email],
    );
    await logActivity(user.email, 'update_page', 'index', 'Memperbarui Hero, Showreel & Statistik');
    return jsonOk({ ok: true });
  } catch (err) {
    return jsonErr(err instanceof Error ? err.message : 'Gagal menyimpan perubahan beranda.', 400);
  }
};
