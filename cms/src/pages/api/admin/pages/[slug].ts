import crypto from 'node:crypto';
import type { APIRoute } from 'astro';
import { dbAll, dbGet, dbRun } from '../../../../lib/db';
import { canEditPages, getSessionUser, logActivity, verifySameOrigin } from '../../../../lib/auth';
import {
  appendProseBlock,
  applyVisualEdits,
  extractEditableContent,
  type BlockPatch,
  type MediaPatch,
} from '../../../../lib/html-blocks';
import { jsonErr, jsonOk } from '../../../../lib/response';

export const GET: APIRoute = async ({ params, cookies }) => {
  const user = await getSessionUser(cookies);
  if (!user) return jsonErr('Unauthorized', 401);

  const slug = params.slug || 'index';
  const page = await dbGet<{
    slug: string;
    title: string;
    description: string;
    lang: string;
    category: string;
    status: string;
    meta_json: string;
    html_content: string;
    updated_at: string;
    updated_by: string;
  }>('SELECT * FROM pages WHERE slug = ?', [slug]);

  if (!page) return jsonErr('Halaman tidak ditemukan', 404);

  const extracted = extractEditableContent(page.html_content);
  const revisions = await dbAll<{
    id: string;
    title: string;
    created_at: string;
    created_by: string;
    note: string;
  }>('SELECT id, title, created_at, created_by, note FROM page_revisions WHERE slug = ? ORDER BY created_at DESC LIMIT 20', [slug]);

  return jsonOk({ ok: true, page, ...extracted, revisions });
};

export const PUT: APIRoute = async ({ params, request, cookies }) => {
  const user = await getSessionUser(cookies);
  if (!user) return jsonErr('Unauthorized', 401);
  if (!verifySameOrigin(request)) return jsonErr('Origin tidak valid.', 403);
  if (!canEditPages(user)) return jsonErr('Hanya Editor/Administrator yang dapat mengubah halaman.', 403);

  const slug = params.slug || 'index';
  const existing = await dbGet<{
    slug: string;
    title: string;
    description: string;
    status: string;
    meta_json: string;
    html_content: string;
  }>('SELECT slug, title, description, status, meta_json, html_content FROM pages WHERE slug = ?', [slug]);

  if (!existing) return jsonErr('Halaman tidak ditemukan', 404);

  try {
    const body = (await request.json()) as {
      mode?: 'blocks' | 'raw' | 'seo' | 'add-prose';
      title?: string;
      description?: string;
      category?: string;
      status?: 'published' | 'draft';
      meta_json?: string;
      html_content?: string;
      blocks?: BlockPatch[];
      media?: MediaPatch[];
      addProse?: { kind: 'h2' | 'h3' | 'p' | 'blockquote'; text: string };
      seoPatch?: {
        title?: string;
        description?: string;
        canonical?: string;
        robots?: string;
        ogTitle?: string;
        ogDescription?: string;
        ogImage?: string;
        twitterImage?: string;
        jsonld?: string[];
      };
      note?: string;
    };

    const now = new Date().toISOString();

    await dbRun(
      'INSERT INTO page_revisions (id, slug, title, description, meta_json, html_content, created_at, created_by, note) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [
        crypto.randomUUID(),
        slug,
        existing.title,
        existing.description,
        existing.meta_json,
        existing.html_content,
        now,
        user.email,
        body.note || `Simpan (${body.mode || 'edit'})`,
      ],
    );

    let nextHtml = existing.html_content;
    if (body.mode === 'blocks') {
      nextHtml = applyVisualEdits(existing.html_content, body.blocks || [], body.media || []);
    } else if (body.mode === 'add-prose' && body.addProse) {
      nextHtml = appendProseBlock(existing.html_content, body.addProse.kind, body.addProse.text);
    } else if (typeof body.html_content === 'string') {
      nextHtml = body.html_content;
    }

    let nextMeta = JSON.parse(existing.meta_json) as Record<string, unknown>;
    if (typeof body.meta_json === 'string') {
      nextMeta = JSON.parse(body.meta_json) as Record<string, unknown>;
    }

    let nextTitle = typeof body.title === 'string' ? body.title : existing.title;
    let nextDesc = typeof body.description === 'string' ? body.description : existing.description;

    if (body.seoPatch) {
      const p = body.seoPatch;
      if (typeof p.title === 'string') {
        nextTitle = p.title;
        nextMeta.title = p.title;
      }
      if (typeof p.description === 'string') {
        nextDesc = p.description;
        nextMeta.description = p.description;
      }
      if (typeof p.canonical === 'string') nextMeta.canonical = p.canonical;
      if (typeof p.robots === 'string') {
        if (p.robots.trim()) nextMeta.robots = p.robots.trim();
        else delete nextMeta.robots;
      }
      if (typeof p.twitterImage === 'string') nextMeta.twitterImage = p.twitterImage;
      if (Array.isArray(p.jsonld)) nextMeta.jsonld = p.jsonld;
      if (nextMeta.og && typeof nextMeta.og === 'object') {
        const og = nextMeta.og as Record<string, unknown>;
        if (typeof p.ogTitle === 'string') og.title = p.ogTitle;
        if (typeof p.ogDescription === 'string') og.description = p.ogDescription;
        if (typeof p.ogImage === 'string') og.image = p.ogImage;
      }
    } else {
      if (typeof nextMeta.title === 'string') nextTitle = nextMeta.title;
      if (typeof nextMeta.description === 'string') nextDesc = nextMeta.description;
    }

    const nextStatus =
      body.status === 'draft'
        ? 'draft'
        : body.status === 'published'
          ? 'published'
          : existing.status || 'published';
    const nextMetaStr = JSON.stringify(nextMeta, null, 2);

    await dbRun(
      'UPDATE pages SET title = ?, description = ?, status = ?, meta_json = ?, html_content = ?, updated_at = ?, updated_by = ? WHERE slug = ?',
      [nextTitle, nextDesc, nextStatus, nextMetaStr, nextHtml, now, user.email, slug],
    );

    if (typeof body.category === 'string' && body.category.trim()) {
      await dbRun('UPDATE pages SET category = ? WHERE slug = ?', [body.category.trim(), slug]);
    }

    await logActivity(user.email, 'update_page', slug, body.note || `Mode: ${body.mode || 'manual'}`);
    const extracted = extractEditableContent(nextHtml);

    return jsonOk({ ok: true, updatedAt: now, ...extracted });
  } catch (err) {
    return jsonErr(err instanceof Error ? err.message : 'Gagal menyimpan perubahan halaman.', 400);
  }
};

export const DELETE: APIRoute = async ({ params, request, cookies }) => {
  const user = await getSessionUser(cookies);
  if (!user) return jsonErr('Unauthorized', 401);
  if (!verifySameOrigin(request)) return jsonErr('Origin tidak valid.', 403);
  if (!canEditPages(user)) return jsonErr('Hanya Editor/Administrator yang dapat menghapus halaman.', 403);

  const slug = params.slug || '';
  if (!slug || slug === 'index' || slug === '404') {
    return jsonErr('Halaman utama (index) dan 404 tidak boleh dihapus.', 400);
  }

  await dbRun('DELETE FROM pages WHERE slug = ?', [slug]);
  await logActivity(user.email, 'delete_page', slug, 'Menghapus halaman');
  return jsonOk({ ok: true });
};
