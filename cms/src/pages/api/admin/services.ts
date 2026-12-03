import crypto from 'node:crypto';
import type { APIRoute } from 'astro';
import { dbAll, dbGet, dbRun } from '../../../lib/db';
import { canEditPages, getSessionUser, logActivity, verifySameOrigin } from '../../../lib/auth';
import { applyServicePageEdits, extractServicePage } from '../../../lib/services';
import { jsonErr, jsonOk } from '../../../lib/response';

export const GET: APIRoute = async ({ cookies }) => {
  const user = await getSessionUser(cookies);
  if (!user) return jsonErr('Unauthorized', 401);
  const rows = await dbAll<{ slug: string; status: string; html_content: string; updated_at: string }>(
    "SELECT slug, status, html_content, updated_at FROM pages WHERE slug LIKE 'layanan-%' AND slug != 'layanan-web-konten' ORDER BY slug ASC",
  );
  return jsonOk({ ok: true, items: rows.map(extractServicePage) });
};

export const PUT: APIRoute = async ({ request, cookies }) => {
  const user = await getSessionUser(cookies);
  if (!user) return jsonErr('Unauthorized', 401);
  if (!verifySameOrigin(request)) return jsonErr('Origin tidak valid.', 403);
  if (!canEditPages(user)) return jsonErr('Tidak memiliki izin mengedit layanan.', 403);

  try {
    const body = (await request.json()) as Record<string, any>;
    const slug = String(body.slug || '').trim();
    if (!slug) return jsonErr('Slug layanan wajib diisi.', 400);

    const existing = await dbGet<{ title: string; description: string; status: string; meta_json: string; html_content: string }>(
      'SELECT title, description, status, meta_json, html_content FROM pages WHERE slug = ?',
      [slug],
    );
    if (!existing) return jsonErr('Halaman layanan tidak ditemukan.', 404);

    let homeHtml: string | undefined;
    if (body.syncLogos) {
      const home = await dbGet<{ html_content: string }>("SELECT html_content FROM pages WHERE slug = 'index'");
      homeHtml = home?.html_content;
    }

    const now = new Date().toISOString();
    await dbRun(
      'INSERT INTO page_revisions (id, slug, title, description, meta_json, html_content, created_at, created_by, note) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [crypto.randomUUID(), slug, existing.title, existing.description, existing.meta_json, existing.html_content, now, user.email, 'Update via Editor Layanan'],
    );

    const edited = applyServicePageEdits(
      existing.html_content,
      existing.meta_json,
      {
        title: String(body.title || ''),
        leadText: String(body.leadText || ''),
        heroVideo: String(body.heroVideo || ''),
        offerChapo: String(body.offerChapo || ''),
        offerSide: String(body.offerSide || ''),
        subItems: Array.isArray(body.subItems) ? body.subItems : [],
        outcomes: Array.isArray(body.outcomes) ? body.outcomes : [],
      },
      homeHtml,
    );

    const nextStatus =
      body.status === 'draft'
        ? 'draft'
        : body.status === 'published'
          ? 'published'
          : existing.status || 'published';

    await dbRun(
      'UPDATE pages SET description = ?, status = ?, meta_json = ?, html_content = ?, updated_at = ?, updated_by = ? WHERE slug = ?',
      [String(body.leadText || existing.description).trim(), nextStatus, edited.metaJson, edited.htmlContent, now, user.email, slug],
    );
    await logActivity(user.email, 'update_page', slug, `Memperbarui layanan ${body.title}`);
    return jsonOk({ ok: true });
  } catch (err) {
    return jsonErr(err instanceof Error ? err.message : 'Gagal menyimpan layanan.', 400);
  }
};
