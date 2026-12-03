import crypto from 'node:crypto';
import type { APIRoute } from 'astro';
import { dbAll, dbGet, dbRun } from '../../../lib/db';
import { canEditPages, getSessionUser, logActivity, verifySameOrigin } from '../../../lib/auth';
import { buildArticleDocuments, extractArticleFromPage, syncBeritaIndexPage } from '../../../lib/articles';
import { jsonErr, jsonOk } from '../../../lib/response';

function stripUnsafeArticleScripts(html: string): string {
  return html
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');
}

export const GET: APIRoute = async ({ cookies }) => {
  const user = await getSessionUser(cookies);
  if (!user) return jsonErr('Unauthorized', 401);

  const rows = await dbAll<{
    slug: string;
    title: string;
    description: string;
    status: string;
    meta_json: string;
    html_content: string;
    updated_at: string;
    updated_by: string;
  }>("SELECT * FROM pages WHERE slug LIKE 'berita-%' ORDER BY updated_at DESC");

  const articles = rows.map(extractArticleFromPage).sort((a, b) => (a.publishedDate < b.publishedDate ? 1 : -1));
  return jsonOk({ ok: true, articles });
};

export const POST: APIRoute = async ({ request, cookies }) => {
  const user = await getSessionUser(cookies);
  if (!user) return jsonErr('Unauthorized', 401);
  if (!verifySameOrigin(request)) return jsonErr('Origin tidak valid.', 403);

  try {
    const body = (await request.json()) as {
      slug?: string;
      title?: string;
      excerpt?: string;
      publishedDate?: string;
      category?: string;
      coverImage?: string;
      bodyHtml?: string;
      status?: 'published' | 'draft';
    };

    const title = (body.title || '').trim();
    if (!title) return jsonErr('Judul artikel wajib diisi.', 400);

    let rawSlug = (body.slug || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-|-$/g, '');
    if (!rawSlug) {
      rawSlug = title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 60);
    }
    const slug = rawSlug.startsWith('berita-') ? rawSlug : `berita-${rawSlug}`;

    const exists = await dbGet<{ slug: string }>('SELECT slug FROM pages WHERE slug = ?', [slug]);
    if (exists) {
      return jsonErr(`Artikel dengan slug "${slug}" sudah ada. Silakan ubah slug-nya.`, 409);
    }

    const excerpt = (body.excerpt || title).trim();
    const publishedDate = (body.publishedDate || new Date().toISOString().slice(0, 10)).trim();
    const category = (body.category || 'Tips marketplace').trim();
    const coverImage = (body.coverImage || 'assets/img/hcm/kosong-1x1.jpg').trim();
    const rawBody = (body.bodyHtml || '<p>Tulis isi artikel di sini.</p>').trim();
    const bodyHtml = canEditPages(user) ? rawBody : stripUnsafeArticleScripts(rawBody);
    const status = body.status === 'draft' ? 'draft' : 'published';

    const existingRows = await dbAll<{
      slug: string;
      title: string;
      description: string;
      status: string;
      meta_json: string;
      html_content: string;
      updated_at: string;
      updated_by: string;
    }>("SELECT * FROM pages WHERE slug LIKE 'berita-%' AND status = 'published'");
    const latestPrev = existingRows.map(extractArticleFromPage).sort((a, b) => (a.publishedDate < b.publishedDate ? 1 : -1))[0] || null;

    const doc = buildArticleDocuments(
      { slug, title, excerpt, publishedDate, category, coverImage, bodyHtml },
      latestPrev ? { slug: latestPrev.slug, title: latestPrev.title, publishedDate: latestPrev.publishedDate, coverImage: latestPrev.coverImage } : null,
      null,
    );

    const now = new Date().toISOString();
    await dbRun(
      'INSERT INTO pages (slug, title, description, lang, category, status, meta_json, html_content, updated_at, updated_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [slug, doc.fullTitle, excerpt, 'id', 'berita', status, doc.metaJson, doc.htmlContent, now, user.email],
    );

    await syncBeritaIndexPage(user.email);
    await logActivity(user.email, 'create_article', slug, `${title} (${status})`);

    return jsonOk({ ok: true, slug }, 201);
  } catch (err) {
    return jsonErr(err instanceof Error ? err.message : 'Gagal membuat artikel.', 500);
  }
};

export const PUT: APIRoute = async ({ request, cookies }) => {
  const user = await getSessionUser(cookies);
  if (!user) return jsonErr('Unauthorized', 401);
  if (!verifySameOrigin(request)) return jsonErr('Origin tidak valid.', 403);

  try {
    const body = (await request.json()) as {
      slug?: string;
      title?: string;
      excerpt?: string;
      publishedDate?: string;
      category?: string;
      coverImage?: string;
      bodyHtml?: string;
      status?: 'published' | 'draft';
    };
    const slug = (body.slug || '').trim();
    if (!slug) return jsonErr('Slug artikel wajib diisi.', 400);

    const existing = await dbGet<{
      slug: string;
      title: string;
      description: string;
      meta_json: string;
      html_content: string;
    }>('SELECT slug, title, description, meta_json, html_content FROM pages WHERE slug = ?', [slug]);
    if (!existing) return jsonErr('Artikel tidak ditemukan.', 404);

    const now = new Date().toISOString();
    await dbRun(
      'INSERT INTO page_revisions (id, slug, title, description, meta_json, html_content, created_at, created_by, note) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [crypto.randomUUID(), slug, existing.title, existing.description, existing.meta_json, existing.html_content, now, user.email, 'Simpan via Editor Artikel'],
    );

    const allArticles = (
      await dbAll<{
        slug: string;
        title: string;
        description: string;
        status: string;
        meta_json: string;
        html_content: string;
        updated_at: string;
        updated_by: string;
      }>("SELECT * FROM pages WHERE slug LIKE 'berita-%'")
    )
      .map(extractArticleFromPage)
      .sort((a, b) => (a.publishedDate < b.publishedDate ? 1 : -1));

    const otherArticles = allArticles.filter((a) => a.slug !== slug && a.status === 'published');
    const prevArt = otherArticles[0] || null;
    const nextArt = otherArticles[1] || null;

    const title = (body.title || existing.title).trim();
    const excerpt = (body.excerpt || existing.description).trim();
    const publishedDate = (body.publishedDate || now.slice(0, 10)).trim();
    const category = (body.category || 'Tips marketplace').trim();
    const coverImage = (body.coverImage || 'assets/img/hcm/kosong-1x1.jpg').trim();
    const rawBody = (body.bodyHtml || '<p></p>').trim();
    const bodyHtml = canEditPages(user) ? rawBody : stripUnsafeArticleScripts(rawBody);
    const status = body.status === 'draft' ? 'draft' : 'published';

    const doc = buildArticleDocuments(
      { slug, title, excerpt, publishedDate, category, coverImage, bodyHtml },
      prevArt ? { slug: prevArt.slug, title: prevArt.title, publishedDate: prevArt.publishedDate, coverImage: prevArt.coverImage } : null,
      nextArt ? { slug: nextArt.slug, title: nextArt.title, publishedDate: nextArt.publishedDate, coverImage: nextArt.coverImage } : null,
    );

    await dbRun(
      'UPDATE pages SET title = ?, description = ?, status = ?, meta_json = ?, html_content = ?, updated_at = ?, updated_by = ? WHERE slug = ?',
      [doc.fullTitle, excerpt, status, doc.metaJson, doc.htmlContent, now, user.email, slug],
    );

    await syncBeritaIndexPage(user.email);
    await logActivity(user.email, 'update_article', slug, `${title} (${status})`);

    return jsonOk({ ok: true, slug });
  } catch (err) {
    return jsonErr(err instanceof Error ? err.message : 'Gagal memperbarui artikel.', 500);
  }
};

export const DELETE: APIRoute = async ({ request, cookies }) => {
  const user = await getSessionUser(cookies);
  if (!user) return jsonErr('Unauthorized', 401);
  if (!verifySameOrigin(request)) return jsonErr('Origin tidak valid.', 403);
  if (!canEditPages(user)) return jsonErr('Hanya Editor/Administrator yang dapat menghapus artikel.', 403);

  const body = (await request.json()) as { slug?: string };
  const slug = (body.slug || '').trim();
  if (!slug || !slug.startsWith('berita-')) {
    return jsonErr('Slug artikel tidak valid.', 400);
  }

  await dbRun('DELETE FROM pages WHERE slug = ?', [slug]);
  await syncBeritaIndexPage(user.email);
  await logActivity(user.email, 'delete_article', slug, 'Menghapus artikel berita');
  return jsonOk({ ok: true });
};
