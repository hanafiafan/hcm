import crypto from 'node:crypto';
import type { APIRoute } from 'astro';
import { dbAll, dbGet, dbRun } from '../../../lib/db';
import { canEditPages, getSessionUser, logActivity, verifySameOrigin } from '../../../lib/auth';
import {
  applyBeforeAfter,
  applyCaseStudyEdits,
  extractBeforeAfter,
  extractCaseStudyFromPage,
  syncPortofolioIndexPage,
  type BeforeAfterCase,
} from '../../../lib/portfolio';
import { jsonErr, jsonOk } from '../../../lib/response';

export const GET: APIRoute = async ({ cookies }) => {
  const user = await getSessionUser(cookies);
  if (!user) return jsonErr('Unauthorized', 401);

  const rows = await dbAll<{
    slug: string;
    title: string;
    description: string;
    status: string;
    html_content: string;
    updated_at: string;
  }>("SELECT slug, title, description, status, html_content, updated_at FROM pages WHERE slug LIKE 'kasus-%' ORDER BY slug ASC");

  const portPage = await dbGet<{ html_content: string }>("SELECT html_content FROM pages WHERE slug = 'portofolio'");
  const beforeAfter = portPage ? extractBeforeAfter(portPage.html_content) : [];

  return jsonOk({ ok: true, items: rows.map(extractCaseStudyFromPage), beforeAfter });
};

export const POST: APIRoute = async ({ request, cookies }) => {
  const user = await getSessionUser(cookies);
  if (!user) return jsonErr('Unauthorized', 401);
  if (!verifySameOrigin(request)) return jsonErr('Origin tidak valid.', 403);
  if (!canEditPages(user)) return jsonErr('Tidak memiliki izin mengedit portofolio.', 403);

  try {
    const body = (await request.json()) as Record<string, any>;
    const title = String(body.title || '').trim();
    if (!title) return jsonErr('Judul studi kasus wajib diisi.', 400);

    let rawSlug = String(body.slug || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-|-$/g, '');
    if (!rawSlug) rawSlug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50);
    const slug = rawSlug.startsWith('kasus-') ? rawSlug : `kasus-${rawSlug}`;

    const exists = await dbGet<{ slug: string }>('SELECT slug FROM pages WHERE slug = ?', [slug]);
    if (exists) return jsonErr(`Studi kasus dengan slug "${slug}" sudah ada.`, 409);

    const tpl = await dbGet<{ meta_json: string; html_content: string }>(
      "SELECT meta_json, html_content FROM pages WHERE slug = 'kasus-skincare'",
    );
    if (!tpl) return jsonErr('Template kasus-skincare tidak ditemukan.', 500);

    const edited = applyCaseStudyEdits(tpl.html_content, tpl.meta_json, {
      slug,
      title,
      subtitle: String(body.subtitle || title).trim(),
      heroImage: String(body.heroImage || 'assets/img/hcm/skincare-1.jpg').trim(),
      question: String(body.question || `Bagaimana ${title} mencapai pertumbuhan terukur di marketplace`).trim(),
      client: String(body.client || 'Brand Klien').trim(),
      category: String(body.category || 'Skincare & beauty').trim(),
      service: String(body.service || 'Creative Visual').trim(),
      platform: String(body.platform || 'Shopee & TikTok Shop').trim(),
      challenge: String(body.challenge || '').trim(),
      middleImage: String(body.middleImage || body.heroImage || 'assets/img/hcm/skincare-1.jpg').trim(),
      solution: String(body.solution || '').trim(),
      result: String(body.result || '').trim(),
      gallery: Array.isArray(body.gallery) ? body.gallery : [],
    });

    const now = new Date().toISOString();
    const status = body.status === 'draft' ? 'draft' : 'published';
    await dbRun(
      'INSERT INTO pages (slug, title, description, lang, category, status, meta_json, html_content, updated_at, updated_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [slug, edited.fullTitle, String(body.subtitle || title).trim(), 'id', 'portofolio', status, edited.metaJson, edited.htmlContent, now, user.email],
    );
    await syncPortofolioIndexPage(user.email);
    await logActivity(user.email, 'create_page', slug, `Studi kasus baru: ${title}`);

    return jsonOk({ ok: true, slug }, 201);
  } catch (err) {
    return jsonErr(err instanceof Error ? err.message : 'Gagal membuat studi kasus.', 500);
  }
};

export const PUT: APIRoute = async ({ request, cookies }) => {
  const user = await getSessionUser(cookies);
  if (!user) return jsonErr('Unauthorized', 401);
  if (!verifySameOrigin(request)) return jsonErr('Origin tidak valid.', 403);
  if (!canEditPages(user)) return jsonErr('Tidak memiliki izin mengedit portofolio.', 403);

  try {
    const body = (await request.json()) as Record<string, any>;

    if (body.mode === 'before-after' && Array.isArray(body.beforeAfter)) {
      const portPage = await dbGet<{ html_content: string }>("SELECT html_content FROM pages WHERE slug = 'portofolio'");
      if (!portPage) return jsonErr('Halaman /portofolio tidak ditemukan.', 404);
      const nextHtml = applyBeforeAfter(portPage.html_content, body.beforeAfter as BeforeAfterCase[]);
      await dbRun(
        "UPDATE pages SET html_content = ?, updated_at = ?, updated_by = ? WHERE slug = 'portofolio'",
        [nextHtml, new Date().toISOString(), user.email],
      );
      await logActivity(user.email, 'update_page', 'portofolio', 'Memperbarui metrik Before/After');
      return jsonOk({ ok: true });
    }

    const slug = String(body.slug || '').trim();
    if (!slug) return jsonErr('Slug wajib diisi.', 400);

    const existing = await dbGet<{ slug: string; title: string; description: string; meta_json: string; html_content: string }>(
      'SELECT slug, title, description, meta_json, html_content FROM pages WHERE slug = ?',
      [slug],
    );
    if (!existing) return jsonErr('Studi kasus tidak ditemukan.', 404);

    const now = new Date().toISOString();
    await dbRun(
      'INSERT INTO page_revisions (id, slug, title, description, meta_json, html_content, created_at, created_by, note) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [crypto.randomUUID(), slug, existing.title, existing.description, existing.meta_json, existing.html_content, now, user.email, 'Update via Editor Portofolio'],
    );

    const edited = applyCaseStudyEdits(existing.html_content, existing.meta_json, {
      slug,
      title: String(body.title || existing.title).trim(),
      subtitle: String(body.subtitle || existing.description).trim(),
      heroImage: String(body.heroImage || 'assets/img/hcm/skincare-1.jpg').trim(),
      question: String(body.question || '').trim(),
      client: String(body.client || '').trim(),
      category: String(body.category || '').trim(),
      service: String(body.service || '').trim(),
      platform: String(body.platform || '').trim(),
      challenge: String(body.challenge || '').trim(),
      middleImage: String(body.middleImage || body.heroImage || '').trim(),
      solution: String(body.solution || '').trim(),
      result: String(body.result || '').trim(),
      gallery: Array.isArray(body.gallery) ? body.gallery : [],
    });

    const status = body.status === 'draft' ? 'draft' : 'published';
    await dbRun(
      'UPDATE pages SET title = ?, description = ?, status = ?, meta_json = ?, html_content = ?, updated_at = ?, updated_by = ? WHERE slug = ?',
      [edited.fullTitle, String(body.subtitle || '').trim(), status, edited.metaJson, edited.htmlContent, now, user.email, slug],
    );
    await syncPortofolioIndexPage(user.email);
    await logActivity(user.email, 'update_page', slug, `Studi kasus: ${body.title}`);

    return jsonOk({ ok: true, slug });
  } catch (err) {
    return jsonErr(err instanceof Error ? err.message : 'Gagal menyimpan studi kasus.', 400);
  }
};

export const DELETE: APIRoute = async ({ request, cookies }) => {
  const user = await getSessionUser(cookies);
  if (!user) return jsonErr('Unauthorized', 401);
  if (!verifySameOrigin(request)) return jsonErr('Origin tidak valid.', 403);
  if (!canEditPages(user)) return jsonErr('Tidak memiliki izin menghapus portofolio.', 403);

  const body = (await request.json().catch(() => ({}))) as { slug?: string };
  const slug = String(body.slug || '').trim();
  if (!slug || !slug.startsWith('kasus-')) {
    return jsonErr('Slug studi kasus tidak valid.', 400);
  }

  await dbRun('DELETE FROM pages WHERE slug = ?', [slug]);
  await syncPortofolioIndexPage(user.email);
  await logActivity(user.email, 'delete_page', slug, 'Menghapus studi kasus portofolio');
  return jsonOk({ ok: true });
};
