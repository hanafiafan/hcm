import crypto from 'node:crypto';
import type { APIRoute } from 'astro';
import { dbAll, dbGet, dbRun } from '../../../lib/db';
import { canEditPages, getSessionUser, logActivity, verifySameOrigin } from '../../../lib/auth';
import {
  applyFaqs,
  applyPartnerLogos,
  applyTeamMembers,
  applyTestimonials,
  extractFaqs,
  extractPartnerLogos,
  extractTeamMembers,
  extractTestimonials,
  type FaqItem,
  type PartnerLogoItem,
  type TeamMemberItem,
  type TestimonialItem,
} from '../../../lib/structured';
import { jsonErr, jsonOk } from '../../../lib/response';

export const GET: APIRoute = async ({ cookies, url }) => {
  const user = await getSessionUser(cookies);
  if (!user) return jsonErr('Unauthorized', 401);

  const faqSlug = url.searchParams.get('faqSlug') || 'index';
  const allPages = await dbAll<{ slug: string; title: string; html_content: string }>(
    'SELECT slug, title, html_content FROM pages ORDER BY slug ASC',
  );

  const faqPages = allPages
    .filter((p) => p.html_content.includes('class="qa"'))
    .map((p) => ({ slug: p.slug, title: p.title, count: extractFaqs(p.html_content).length }));

  const targetFaqPage = allPages.find((p) => p.slug === faqSlug) || allPages.find((p) => p.slug === 'index');
  const faqs = targetFaqPage ? extractFaqs(targetFaqPage.html_content) : [];

  const homePage = allPages.find((p) => p.slug === 'index');
  const aboutPage = allPages.find((p) => p.slug === 'tentang');
  const testimonials = homePage ? extractTestimonials(homePage.html_content) : [];
  const team = aboutPage ? extractTeamMembers(aboutPage.html_content) : [];
  const logos = homePage ? extractPartnerLogos(homePage.html_content) : [];

  return jsonOk({ ok: true, faqPages, activeFaqSlug: targetFaqPage?.slug || 'index', faqs, testimonials, team, logos });
};

export const PUT: APIRoute = async ({ request, cookies }) => {
  const user = await getSessionUser(cookies);
  if (!user) return jsonErr('Unauthorized', 401);
  if (!verifySameOrigin(request)) return jsonErr('Origin tidak valid.', 403);
  if (!canEditPages(user)) return jsonErr('Hanya Editor/Administrator yang dapat mengubah elemen terstruktur.', 403);

  try {
    const body = (await request.json()) as {
      type: 'faqs' | 'testimonials' | 'team' | 'logos';
      slug?: string;
      faqs?: FaqItem[];
      testimonials?: TestimonialItem[];
      team?: TeamMemberItem[];
      logos?: PartnerLogoItem[];
    };

    const slug =
      body.type === 'testimonials' || body.type === 'logos'
        ? 'index'
        : body.type === 'team'
          ? 'tentang'
          : body.slug || 'index';
    const row = await dbGet<{ slug: string; title: string; description: string; meta_json: string; html_content: string }>(
      'SELECT slug, title, description, meta_json, html_content FROM pages WHERE slug = ?',
      [slug],
    );
    if (!row) return jsonErr('Halaman tidak ditemukan', 404);

    const now = new Date().toISOString();
    await dbRun(
      'INSERT INTO page_revisions (id, slug, title, description, meta_json, html_content, created_at, created_by, note) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [crypto.randomUUID(), slug, row.title, row.description, row.meta_json, row.html_content, now, user.email, `Update ${body.type} terstruktur`],
    );

    if (body.type === 'faqs' && Array.isArray(body.faqs)) {
      const { html, metaJson } = applyFaqs(row.html_content, row.meta_json, body.faqs);
      await dbRun(
        'UPDATE pages SET html_content = ?, meta_json = ?, updated_at = ?, updated_by = ? WHERE slug = ?',
        [html, metaJson, now, user.email, slug],
      );
      await logActivity(user.email, 'update_faqs', slug, `${body.faqs.length} item FAQ`);
      return jsonOk({ ok: true, updatedAt: now });
    }

    if (body.type === 'testimonials' && Array.isArray(body.testimonials)) {
      const html = applyTestimonials(row.html_content, body.testimonials);
      await dbRun(
        'UPDATE pages SET html_content = ?, updated_at = ?, updated_by = ? WHERE slug = ?',
        [html, now, user.email, slug],
      );
      await logActivity(user.email, 'update_testimonials', slug, `${body.testimonials.length} testimoni`);
      return jsonOk({ ok: true, updatedAt: now });
    }

    if (body.type === 'team' && Array.isArray(body.team)) {
      const html = applyTeamMembers(row.html_content, body.team);
      await dbRun(
        'UPDATE pages SET html_content = ?, updated_at = ?, updated_by = ? WHERE slug = ?',
        [html, now, user.email, slug],
      );
      await logActivity(user.email, 'update_team', slug, `${body.team.length} anggota tim`);
      return jsonOk({ ok: true, updatedAt: now });
    }

    if (body.type === 'logos' && Array.isArray(body.logos)) {
      const html = applyPartnerLogos(row.html_content, body.logos);
      await dbRun(
        'UPDATE pages SET html_content = ?, updated_at = ?, updated_by = ? WHERE slug = ?',
        [html, now, user.email, slug],
      );
      await logActivity(user.email, 'update_logos', slug, `${body.logos.length} logo mitra`);
      return jsonOk({ ok: true, updatedAt: now });
    }

    return jsonErr('Payload tidak valid', 400);
  } catch (err) {
    return jsonErr(err instanceof Error ? err.message : 'Gagal menyimpan data terstruktur.', 400);
  }
};
