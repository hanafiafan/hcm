import crypto from 'node:crypto';
import type { APIRoute } from 'astro';
import { dbGet, dbRun } from '../../../../../lib/db';
import { canEditPages, getSessionUser, logActivity, verifySameOrigin } from '../../../../../lib/auth';
import { jsonErr, jsonOk } from '../../../../../lib/response';

export const POST: APIRoute = async ({ params, request, cookies }) => {
  const user = await getSessionUser(cookies);
  if (!user) return jsonErr('Unauthorized', 401);
  if (!verifySameOrigin(request)) return jsonErr('Origin tidak valid.', 403);
  if (!canEditPages(user)) return jsonErr('Hanya Editor/Administrator yang dapat memulihkan revisi.', 403);

  const slug = params.slug || '';
  const body = (await request.json()) as { revisionId?: string };
  if (!body.revisionId) return jsonErr('revisionId wajib diisi', 400);

  const rev = await dbGet<{
    id: string;
    slug: string;
    title: string;
    description: string;
    meta_json: string;
    html_content: string;
    created_at: string;
  }>('SELECT * FROM page_revisions WHERE id = ? AND slug = ?', [body.revisionId, slug]);

  if (!rev) return jsonErr('Revisi tidak ditemukan', 404);

  const current = await dbGet<{
    title: string;
    description: string;
    meta_json: string;
    html_content: string;
  }>('SELECT title, description, meta_json, html_content FROM pages WHERE slug = ?', [slug]);

  const now = new Date().toISOString();
  if (current) {
    await dbRun(
      'INSERT INTO page_revisions (id, slug, title, description, meta_json, html_content, created_at, created_by, note) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [crypto.randomUUID(), slug, current.title, current.description, current.meta_json, current.html_content, now, user.email, `Backup sebelum restore ke ${rev.created_at}`],
    );
  }

  await dbRun(
    'UPDATE pages SET title = ?, description = ?, meta_json = ?, html_content = ?, updated_at = ?, updated_by = ? WHERE slug = ?',
    [rev.title, rev.description, rev.meta_json, rev.html_content, now, user.email, slug],
  );
  await logActivity(user.email, 'restore_revision', slug, `Restore ke revisi ${rev.created_at}`);

  return jsonOk({ ok: true });
};
