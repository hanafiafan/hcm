import * as cheerio from 'cheerio';
import { dbAll, dbGet, dbRun } from './db.ts';

export interface CaseStudyData {
  slug: string;
  title: string;
  subtitle: string;
  heroImage: string;
  question: string;
  client: string;
  category: string;
  service: string;
  platform: string;
  challenge: string;
  middleImage: string;
  solution: string;
  result: string;
  gallery: { src: string; alt: string }[];
  status: 'published' | 'draft';
  updatedAt: string;
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function paragraphsToHtml(text: string): string {
  return text
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => `<p>${escapeHtml(p).replace(/\n/g, '<br>')}</p>`)
    .join('');
}

function htmlToParagraphs($el: cheerio.Cheerio<any>): string {
  const ps = $el.find('p').toArray().map((p) => cheerio.load(p)('p').text().replace(/\s+/g, ' ').trim());
  if (ps.length > 0) return ps.join('\n\n');
  return $el.text().replace(/\s+/g, ' ').trim();
}

export function extractCaseStudyFromPage(row: {
  slug: string;
  title: string;
  description: string;
  status: string;
  html_content: string;
  updated_at: string;
}): CaseStudyData {
  const $ = cheerio.load(row.html_content, null, false);
  const $h1 = $('h1.vd-haut__t').first().clone();
  $h1.find('.etoile').remove();
  const title = $h1.text().replace(/\s+/g, ' ').trim() || row.slug;
  const subtitle = $('p.vd-haut__p').first().text().replace(/\s+/g, ' ').trim() || row.description;
  const heroImage = $('.vd-haut__carre img').first().attr('src') || 'assets/img/hcm/skincare-1.jpg';

  const $q = $('#t-recit').first().clone();
  $q.find('.baila--ponct').remove();
  const question = $q.text().replace(/\s+/g, ' ').trim();

  const facts: Record<string, string> = {};
  $('.facts > div').each((_i, el) => {
    const k = $(el).find('dt').text().trim().toLowerCase();
    const v = $(el).find('dd').text().replace(/\s+/g, ' ').trim();
    if (k) facts[k] = v;
  });

  const challenge = htmlToParagraphs($('#pj-volet-01'));
  const solution = htmlToParagraphs($('#pj-volet-02'));
  const result = htmlToParagraphs($('#pj-volet-03'));
  const middleImage = $('.pj-recit__vis img').first().attr('src') || heroImage;

  const gallery: { src: string; alt: string }[] = [];
  $('.gal__mur img').each((_i, el) => {
    const src = $(el).attr('src') || '';
    if (!src) return;
    gallery.push({ src, alt: $(el).attr('alt') || title });
  });

  return {
    slug: row.slug,
    title,
    subtitle,
    heroImage,
    question,
    client: facts['klien'] || 'Brand Klien',
    category: facts['kategori'] || 'Skincare & beauty',
    service: facts['layanan'] || 'Creative Visual',
    platform: facts['platform'] || 'Shopee & TikTok Shop',
    challenge,
    middleImage,
    solution,
    result,
    gallery,
    status: row.status === 'draft' ? 'draft' : 'published',
    updatedAt: row.updated_at,
  };
}

export function applyCaseStudyEdits(
  existingHtml: string,
  existingMetaJson: string,
  data: Omit<CaseStudyData, 'status' | 'updatedAt'>,
): { htmlContent: string; metaJson: string; fullTitle: string } {
  const $ = cheerio.load(existingHtml, null, false);

  $('h1.vd-haut__t').first().html(`<span class="nw">${escapeHtml(data.title)}<span class="etoile" aria-hidden="true"></span></span>`);
  $('p.vd-haut__p').first().text(data.subtitle);
  const $heroImg = $('.vd-haut__carre img').first();
  if ($heroImg.length) {
    $heroImg.attr('src', data.heroImage);
    $heroImg.attr('alt', data.title);
  }

  if ($('#t-recit').length && data.question) {
    $('#t-recit').html(`${escapeHtml(data.question)}<span class="baila baila--ponct">&#8239;?</span>`);
  }

  const shapeByService = data.service.toLowerCase().includes('ads')
    ? 'forme--sceau forme--lavande'
    : data.service.toLowerCase().includes('kol')
      ? 'forme--trefle forme--vert'
      : data.service.toLowerCase().includes('web')
        ? 'forme--etoile-huit forme--citron'
        : 'forme--fleur forme--papaye';

  const $facts = $('.facts').first();
  if ($facts.length) {
    $facts.html(
      `<div><dt class="label">Klien</dt><dd>${escapeHtml(data.client)}</dd></div>` +
        `<div><dt class="label">Kategori</dt><dd>${escapeHtml(data.category)}</dd></div>` +
        `<div><dt class="label">Layanan</dt><dd><span class="nw"><span class="forme ${shapeByService}" aria-hidden="true"></span> ${escapeHtml(data.service)}</span></dd></div>` +
        `<div><dt class="label">Platform</dt><dd>${escapeHtml(data.platform)}</dd></div>`,
    );
  }

  if ($('#pj-volet-01').length) $('#pj-volet-01').html(paragraphsToHtml(data.challenge));
  if ($('#pj-volet-02').length) $('#pj-volet-02').html(paragraphsToHtml(data.solution));
  if ($('#pj-volet-03').length) $('#pj-volet-03').html(paragraphsToHtml(data.result));

  const $midImg = $('.pj-recit__vis img').first();
  if ($midImg.length) {
    $midImg.attr('src', data.middleImage || data.heroImage);
    $midImg.attr('alt', data.title);
  }

  const $galMur = $('.gal__mur').first();
  if ($galMur.length && data.gallery.length > 0) {
    const col1: string[] = [];
    const col2: string[] = [];
    data.gallery.forEach((g, idx) => {
      const fig = `<figure class="gal__f media" style="order:${idx}" data-reveal><img src="${escapeHtml(g.src)}" alt="${escapeHtml(g.alt || data.title)}" width="720" height="900" loading="lazy" decoding="async"></figure>`;
      if (idx % 2 === 0) col1.push(fig);
      else col2.push(fig);
    });
    $galMur.html(`<div class="gal__col">${col1.join('')}</div><div class="gal__col">${col2.join('')}</div>`);
  }

  const fullTitle = `${data.title} | Portofolio HCM`;
  let nextMetaStr = existingMetaJson;
  try {
    const meta = JSON.parse(existingMetaJson) as Record<string, any>;
    meta.title = fullTitle;
    meta.description = data.subtitle;
    meta.canonical = `%%origin%%/${data.slug}`;
    meta.alternates = [
      { hreflang: 'id', href: `%%origin%%/${data.slug}` },
      { hreflang: 'x-default', href: `%%origin%%/${data.slug}` },
    ];
    if (meta.og) {
      meta.og.title = fullTitle;
      meta.og.description = data.subtitle;
      meta.og.url = `%%origin%%/${data.slug}`;
    }
    nextMetaStr = JSON.stringify(meta, null, 2);
  } catch {
    // keep existing
  }

  return { htmlContent: $.html(), metaJson: nextMetaStr, fullTitle };
}

export interface BeforeAfterMetric {
  label: string;
  value: string;
  delta: string;
  primary?: boolean;
}

export interface BeforeAfterCase {
  title: string;
  subtitle: string;
  before: BeforeAfterMetric[];
  after: BeforeAfterMetric[];
}

export function extractBeforeAfter(html: string): BeforeAfterCase[] {
  const $ = cheerio.load(html, null, false);
  const cases: BeforeAfterCase[] = [];

  $('.ba__kasus').each((_i, el) => {
    const $k = $(el);
    const title = $k.find('.ba__j').text().trim();
    const subtitle = $k.find('.ba__s').text().trim();
    const parseSide = (sel: string): BeforeAfterMetric[] => {
      const out: BeforeAfterMetric[] = [];
      $k.find(`${sel} .ba__m`).each((_j, li) => {
        const $li = $(li);
        const label = $li.find('.ba__ml').text().trim();
        const value = $li.find('.ba__mv').text().trim();
        const $md = $li.find('.ba__md').clone();
        $md.find('span').remove();
        const delta = $md.text().replace(/\s+/g, ' ').trim();
        out.push({ label, value, delta, primary: $li.hasClass('ba__m--pri') });
      });
      return out;
    };
    cases.push({ title, subtitle, before: parseSide('.ba__k--before'), after: parseSide('.ba__k--after') });
  });
  return cases;
}

export function applyBeforeAfter(html: string, cases: BeforeAfterCase[]): string {
  const $ = cheerio.load(html, null, false);
  const $wrap = $('#before-after .wrap').first();
  if (!$wrap.length) throw new Error('Bagian Before/After tidak ditemukan di /portofolio.');

  $wrap.find('.ba__kasus').remove();
  const renderList = (metrics: BeforeAfterMetric[]) =>
    metrics
      .map(
        (m, idx) =>
          `<li class="ba__m${idx === 0 || m.primary ? ' ba__m--pri' : ''}"><span class="ba__ml">${escapeHtml(m.label)}</span><strong class="ba__mv">${escapeHtml(m.value)}</strong><span class="ba__md"><span aria-hidden="true">▲</span><span class="sr-only">naik </span> ${escapeHtml(m.delta)}</span></li>`,
      )
      .join('');

  cases.forEach((c) => {
    $wrap.append(
      `<div class="ba__kasus" data-reveal>
      <h3 class="ba__j">${escapeHtml(c.title)}</h3>
      <p class="ba__s">${escapeHtml(c.subtitle)}</p>
      <div class="ba__pair">
        <figure class="ba__k ba__k--before">
          <figcaption class="ba__tab">Before</figcaption>
          <div class="ba__card"><p class="ba__ct">Metrik utama</p><ul class="ba__ms">${renderList(c.before)}</ul></div>
        </figure>
        <figure class="ba__k ba__k--after">
          <figcaption class="ba__tab">After</figcaption>
          <div class="ba__card"><p class="ba__ct">Metrik utama</p><ul class="ba__ms">${renderList(c.after)}</ul></div>
        </figure>
      </div>
    </div>\n`,
    );
  });
  return $.html();
}

function mapCategorySlug(cat: string): string {
  const c = cat.toLowerCase();
  if (c.includes('parfum')) return 'parfum';
  if (c.includes('f&b') || c.includes('makan')) return 'fnb';
  if (c.includes('fashion')) return 'fashion-dan-lifestyle';
  if (c.includes('pet')) return 'pet-care';
  if (c.includes('dark') || c.includes('luxury')) return 'dark-dan-luxury';
  return 'skincare-dan-beauty';
}

function mapServiceSlug(svc: string): { slug: string; shape: string } {
  const s = svc.toLowerCase();
  if (s.includes('ads') || s.includes('market')) return { slug: 'marketplace-ads', shape: 'forme--sceau forme--lavande' };
  if (s.includes('kol') || s.includes('live')) return { slug: 'kol-live', shape: 'forme--trefle forme--vert' };
  return { slug: 'creative-visual', shape: 'forme--fleur forme--papaye' };
}

/** Syncs all published kasus-* case studies into the /portofolio index grid */
export async function syncPortofolioIndexPage(actorEmail: string): Promise<void> {
  const portPage = await dbGet<{ html_content: string }>('SELECT html_content FROM pages WHERE slug = ?', ['portofolio']);
  if (!portPage) return;

  const rows = await dbAll<{
    slug: string;
    title: string;
    description: string;
    status: string;
    html_content: string;
    updated_at: string;
  }>("SELECT slug, title, description, status, html_content, updated_at FROM pages WHERE slug LIKE 'kasus-%' AND status = 'published' ORDER BY slug ASC");

  const items = rows.map(extractCaseStudyFromPage);
  const $ = cheerio.load(portPage.html_content, null, false);
  const $grid = $('[data-mosaique]').first();
  if (!$grid.length) return;

  const arrowSvg = '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M1 8h13M9 3l5 5-5 5" stroke="currentColor" stroke-width="1.6"/></svg>';
  $grid.empty();

  items.forEach((cs, idx) => {
    const sectSlug = mapCategorySlug(cs.category);
    const svcInfo = mapServiceSlug(cs.service);
    const fmt = svcInfo.slug === 'marketplace-ads' ? 'kampanye' : 'foto';
    const fmtLabel = fmt === 'kampanye' ? 'Marketplace Activation' : 'Foto produk';
    const delay = idx % 3 === 0 ? '' : ` style="--d:${((idx % 3) * 0.08).toFixed(2)}s"`;

    $grid.append(
      `<article class="actu" data-svc="${svcInfo.slug}" data-fmt="${fmt}" data-reveal data-sect="${sectSlug}"${delay}>
  <div class="actu__media"><img src="${escapeHtml(cs.heroImage)}" alt="${escapeHtml(cs.title)}" width="720" height="900" loading="${idx === 0 ? 'eager' : 'lazy'}" decoding="async"><span class="actu__go" aria-hidden="true">${arrowSvg}</span></div>
  <p class="qr__client"><span class="label">${fmtLabel}</span><span class="tag">${escapeHtml(cs.category)}</span><span class="tag tag--metier"><span class="forme ${svcInfo.shape}" aria-hidden="true"></span>${escapeHtml(cs.service)}</span></p>
  <h3 class="actu__t"><a href="${escapeHtml(cs.slug)}" data-verbe="Lihat kasus">${escapeHtml(cs.title)}</a></h3>
</article>`,
    );
  });

  await dbRun(
    'UPDATE pages SET html_content = ?, updated_at = ?, updated_by = ? WHERE slug = ?',
    [$.html(), new Date().toISOString(), actorEmail, 'portofolio'],
  );
}
