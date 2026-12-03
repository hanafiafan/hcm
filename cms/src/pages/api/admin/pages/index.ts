import type { APIRoute } from 'astro';
import { dbGet, dbRun } from '../../../../lib/db';
import { canEditPages, getSessionUser, logActivity, verifySameOrigin } from '../../../../lib/auth';
import { inferCategory } from '../../../../lib/seed';
import { jsonErr, jsonOk } from '../../../../lib/response';

export const POST: APIRoute = async ({ request, cookies }) => {
  const user = await getSessionUser(cookies);
  if (!user) return jsonErr('Unauthorized', 401);
  if (!verifySameOrigin(request)) return jsonErr('Origin tidak valid.', 403);
  if (!canEditPages(user)) return jsonErr('Hanya Editor/Administrator yang dapat membuat halaman.', 403);

  try {
    const body = (await request.json()) as {
      slug?: string;
      title?: string;
      description?: string;
      category?: string;
      templateSlug?: string;
      status?: 'published' | 'draft';
    };

    const rawSlug = (body.slug || '').trim().toLowerCase().replace(/^\/+|\/+$/g, '');
    if (!rawSlug || !/^[a-z0-9][a-z0-9-]*$/.test(rawSlug)) {
      return jsonErr('Slug hanya boleh berisi huruf kecil, angka, dan tanda hubung (-).', 400);
    }

    const exists = await dbGet<{ slug: string }>('SELECT slug FROM pages WHERE slug = ?', [rawSlug]);
    if (exists) {
      return jsonErr(`Halaman dengan slug "${rawSlug}" sudah ada.`, 409);
    }

    const title = (body.title || rawSlug).trim();
    const description = (body.description || '').trim();
    const category = (body.category || inferCategory(rawSlug)).trim();

    // Clone template meta/html from an existing page so all CSS/JS/headers stay consistent
    const templateSlug = (body.templateSlug || 'berita-5-kesalahan-toko-shopee').trim();
    const tpl = await dbGet<{ meta_json: string; html_content: string }>('SELECT meta_json, html_content FROM pages WHERE slug = ?', [templateSlug]);

    let metaObj: Record<string, unknown>;
    let htmlContent: string;

    if (tpl) {
      metaObj = JSON.parse(tpl.meta_json) as Record<string, unknown>;
      metaObj.title = title;
      metaObj.description = description;
      metaObj.canonical = `%%origin%%/${rawSlug}`;
      metaObj.alternates = [
        { hreflang: 'id', href: `%%origin%%/${rawSlug}` },
        { hreflang: 'x-default', href: `%%origin%%/${rawSlug}` },
      ];
      if (metaObj.og && typeof metaObj.og === 'object') {
        const og = metaObj.og as Record<string, unknown>;
        og.title = title;
        og.description = description;
        og.url = `%%origin%%/${rawSlug}`;
      }
      htmlContent = tpl.html_content;
    } else {
      metaObj = {
        lang: 'id',
        title,
        description,
        canonical: `%%origin%%/${rawSlug}`,
        alternates: [
          { hreflang: 'id', href: `%%origin%%/${rawSlug}` },
          { hreflang: 'x-default', href: `%%origin%%/${rawSlug}` },
        ],
        og: {
          type: 'website',
          locale: 'id_ID',
          title,
          description,
          url: `%%origin%%/${rawSlug}`,
          image: '%%origin%%/assets/img/partage-hcm/hcm-banner.jpg',
          imageWidth: '1200',
          imageHeight: '630',
          imageType: 'image/jpeg',
          imageAlt: '%%fullName%%, #YourGrowthPartner',
        },
        twitterImage: '%%origin%%/assets/img/partage-hcm/hcm-banner.jpg',
        headBeforeIcon: [],
        icon: 'assets/img/marque/favicon.png',
        iconType: 'image/png',
        preload: [],
        stylesheets: ['assets/css/hcm.css?v=%%v%%'],
        jsonld: [],
        headTail: [],
        gdifilm: { 'data-gdifilm': 'direct' },
        rss: { title: '%%brand%%', href: '%%origin%%/rss.xml' },
        body: { 'data-page': 'article', 'data-variante': 'allegee', 'data-type-page': 'article' },
        bodyScripts: '<script src="assets/js/hcm.js?v=%%v%%" defer></script>',
        headerAncres: false,
        current: { top: {} },
      };
      htmlContent = `<main id="contenu">\n  <section class="sec papier"><div class="wrap"><h1>${title}</h1><p>${description || 'Konten halaman baru.'}</p></div></section>\n</main>`;
    }

    const initialStatus = body.status === 'published' ? 'published' : 'draft';
    const now = new Date().toISOString();
    await dbRun(
      'INSERT INTO pages (slug, title, description, lang, category, status, meta_json, html_content, updated_at, updated_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [rawSlug, title, description, 'id', category, initialStatus, JSON.stringify(metaObj, null, 2), htmlContent, now, user.email],
    );
    await logActivity(user.email, 'create_page', rawSlug, `Membuat halaman baru (${category})`);

    return jsonOk({ ok: true, slug: rawSlug }, 201);
  } catch (err) {
    return jsonErr(err instanceof Error ? err.message : 'Gagal membuat halaman.', 500);
  }
};
