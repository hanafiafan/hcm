import * as cheerio from 'cheerio';
import { dbAll, dbGet, dbRun } from './db.ts';

export interface ArticleData {
  slug: string;
  title: string;
  excerpt: string;
  publishedDate: string;
  category: string;
  coverImage: string;
  bodyHtml: string;
  status: 'published' | 'draft';
  updatedAt: string;
  updatedBy: string;
}

const MONTHS_ID = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

export function formatIndonesianDate(isoDate: string): string {
  const m = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return isoDate;
  const year = Number(m[1]);
  const monthIdx = Number(m[2]) - 1;
  const day = Number(m[3]);
  return `${day} ${MONTHS_ID[monthIdx] || m[2]} ${year}`;
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function slugifyHeading(text: string, idx: number): string {
  const s = text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return s || `bagian-${idx + 1}`;
}

export function extractArticleFromPage(row: {
  slug: string;
  title: string;
  description: string;
  status: string;
  meta_json: string;
  html_content: string;
  updated_at: string;
  updated_by: string;
}): ArticleData {
  const $ = cheerio.load(row.html_content, null, false);
  const $h1 = $('h1.vd-haut__t').first().clone();
  $h1.find('.etoile').remove();
  const title = $h1.text().replace(/\s+/g, ' ').trim() || row.title.replace(/\s*\|\s*Berita HCM$/, '');
  const excerpt = $('p.vd-haut__p').first().text().replace(/\s+/g, ' ').trim() || row.description;
  const publishedDate = $('p.vd-haut__date time').attr('datetime') || row.updated_at.slice(0, 10);
  const coverImage = $('figure.vd-haut__carre img').first().attr('src') || 'assets/img/hcm/kosong-1x1.jpg';
  const bodyHtml = ($('.ar-prose, [data-prose]').first().html() || '').trim();

  let category = 'Tips marketplace';
  try {
    const meta = JSON.parse(row.meta_json) as { article?: { section?: string } };
    if (meta.article?.section) category = meta.article.section;
  } catch {
    // ignore
  }

  return {
    slug: row.slug,
    title,
    excerpt,
    publishedDate,
    category,
    coverImage,
    bodyHtml,
    status: row.status === 'draft' ? 'draft' : 'published',
    updatedAt: row.updated_at,
    updatedBy: row.updated_by,
  };
}

export function estimateReadMinutes(html: string): number {
  const text = cheerio.load(`<div>${html}</div>`, null, false)('div').text().replace(/\s+/g, ' ').trim();
  const words = text ? text.split(' ').length : 0;
  return Math.max(2, Math.ceil(words / 180));
}

export function buildArticleDocuments(
  input: {
    slug: string;
    title: string;
    excerpt: string;
    publishedDate: string;
    category: string;
    coverImage: string;
    bodyHtml: string;
  },
  prevArticle?: { slug: string; title: string; publishedDate: string; coverImage: string } | null,
  nextArticle?: { slug: string; title: string; publishedDate: string; coverImage: string } | null,
): { metaJson: string; htmlContent: string; fullTitle: string } {
  const fullTitle = `${input.title.trim()} | Berita HCM`;
  const arrowSvg = '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M1 8h13M9 3l5 5-5 5" stroke="currentColor" stroke-width="1.6"/></svg>';

  // Parse bodyHtml to assign IDs to <h2> headings & build Table of Contents
  const $prose = cheerio.load(`<div id="__prose">${input.bodyHtml}</div>`, null, false);
  const tocItems: { id: string; text: string }[] = [];
  $prose('#__prose h2').each((idx, el) => {
    const $h2 = $prose(el);
    const txt = $h2.text().replace(/\s+/g, ' ').trim();
    if (!txt) return;
    const id = $h2.attr('id') || slugifyHeading(txt, idx);
    $h2.attr('id', id);
    tocItems.push({ id, text: txt });
  });
  const processedBody = ($prose('#__prose').html() || '').trim();

  const tocListHtml = tocItems
    .map((item, idx) => {
      const n = String(idx + 1).padStart(2, '0');
      return `<li><a href="#${escapeHtml(item.id)}"><span class="som__n" aria-hidden="true">${n}</span><span class="som__t">${escapeHtml(item.text)}</span></a></li>`;
    })
    .join('');

  const tocSection = tocItems.length > 0
    ? `<aside class="ar-cote" aria-label="Daftar isi" data-som-colle>\n<nav class="som ar-toc" aria-labelledby="t-toc" data-som="[data-prose]"><details class="som__det" open><summary class="som__k"><span class="label" id="t-toc">Daftar isi</span><span class="som__cur" data-som-cur>${tocItems.length} bagian</span><span class="som__ico" aria-hidden="true"></span></summary><ol class="som__l">${tocListHtml}</ol></details></nav>\n    </aside>`
    : '';

  const prevLink = prevArticle
    ? `<a class="ar-pn__lien ar-pn__lien--prec" href="${escapeHtml(prevArticle.slug)}" rel="prev" data-verbe="Baca artikel"><span class="ar-pn__fleche" aria-hidden="true">${arrowSvg}</span><span class="ar-pn__txt"><span class="ar-pn__sens label">Artikel sebelumnya</span><span class="ar-pn__titre">${escapeHtml(prevArticle.title)}</span><span class="ar-pn__date"><time datetime="${escapeHtml(prevArticle.publishedDate)}">${formatIndonesianDate(prevArticle.publishedDate)}</time></span></span><span class="ar-pn__vignette"><img src="${escapeHtml(prevArticle.coverImage)}" alt="" width="800" height="800" loading="lazy" decoding="async"></span></a>`
    : '';
  const nextLink = nextArticle
    ? `<a class="ar-pn__lien ar-pn__lien--suiv" href="${escapeHtml(nextArticle.slug)}" rel="next" data-verbe="Baca artikel"><span class="ar-pn__fleche" aria-hidden="true">${arrowSvg}</span><span class="ar-pn__txt"><span class="ar-pn__sens label">Artikel berikutnya</span><span class="ar-pn__titre">${escapeHtml(nextArticle.title)}</span><span class="ar-pn__date"><time datetime="${escapeHtml(nextArticle.publishedDate)}">${formatIndonesianDate(nextArticle.publishedDate)}</time></span></span><span class="ar-pn__vignette"><img src="${escapeHtml(nextArticle.coverImage)}" alt="" width="800" height="800" loading="lazy" decoding="async"></span></a>`
    : '';

  const htmlContent = `<main id="contenu" class="va va--article vd">

<header class="vd-haut" aria-labelledby="t-page">
  <div class="wrap vd-haut__cadre">
    <div class="vd-haut__txt">
      <a class="lnk ar-retour vd-haut__retour" href="berita">${arrowSvg}Kembali ke berita</a>
      <h1 class="vd-haut__t" style="--approche:0.076em" id="t-page">${escapeHtml(input.title.trim())}<span class="etoile" aria-hidden="true"></span></h1>
      <p class="vd-haut__p">${escapeHtml(input.excerpt.trim())}</p>
      <p class="vd-haut__date"><time datetime="${escapeHtml(input.publishedDate)}">${formatIndonesianDate(input.publishedDate)}</time></p>
    </div>
    <figure class="vd-haut__carre"><img src="${escapeHtml(input.coverImage)}" alt="${escapeHtml(input.title.trim())}" width="1584" height="1584" decoding="async" fetchpriority="high"></figure>
  </div>
</header>

<div class="sec papier ar-corps va-feuille" data-jonction="feuille">
  <div class="wrap ar-grid">
    ${tocSection}
    <div class="prose ar-prose" data-prose>
${processedBody}
    </div>
  </div>
</div>

${(prevLink || nextLink) ? `<div class="sec papier ar-fin"><div class="wrap"><nav class="ar-pn" aria-label="Artikel lainnya">${prevLink}${nextLink}</nav></div></div>` : ''}

</main>`;

  const metaObj = {
    lang: 'id',
    title: fullTitle,
    description: input.excerpt.trim(),
    canonical: `%%origin%%/${input.slug}`,
    alternates: [
      { hreflang: 'id', href: `%%origin%%/${input.slug}` },
      { hreflang: 'x-default', href: `%%origin%%/${input.slug}` },
    ],
    og: {
      type: 'article',
      locale: 'id_ID',
      title: fullTitle,
      description: input.excerpt.trim(),
      url: `%%origin%%/${input.slug}`,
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
    preload: [
      { href: 'assets/fonts/CabinetGrotesk-900.woff2', as: 'font', type: 'font/woff2', crossorigin: '' },
      { as: 'script', href: 'assets/js/hcm.js?v=%%v%%' },
      { href: 'assets/fonts/CabinetGrotesk-400.woff2', as: 'font', type: 'font/woff2', crossorigin: '' },
      { href: 'assets/fonts/CabinetGrotesk-500.woff2', as: 'font', type: 'font/woff2', crossorigin: '' },
      { href: 'assets/fonts/CabinetGrotesk-700.woff2', as: 'font', type: 'font/woff2', crossorigin: '' },
      { href: 'assets/fonts/ClashDisplay-600.woff2', as: 'font', type: 'font/woff2', crossorigin: '' },
    ],
    stylesheets: [
      'assets/css/hcm.css?v=%%v%%',
      'assets/css/p-article.css?v=%%v%%',
      'assets/css/p-variantes-actus.css?v=%%v%%',
      'assets/css/p-variantes-pages.css?v=%%v%%',
      'assets/css/p-variantes.css?v=%%v%%',
      'assets/css/p-variantes-lot4.css?v=%%v%%',
    ],
    jsonld: [
      JSON.stringify(
        {
          '@context': 'https://schema.org',
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Beranda', item: '%%origin%%/' },
            { '@type': 'ListItem', position: 2, name: 'Berita', item: '%%origin%%/berita' },
            { '@type': 'ListItem', position: 3, name: input.title.trim(), item: `%%origin%%/${input.slug}` },
          ],
        },
        null,
        1,
      ),
    ],
    pageJson: '{"type":"page","rubrique":"rse","territoires":[],"expertises":[]}',
    headTail: [],
    gdifilm: { 'data-gdifilm': 'direct' },
    rss: { title: '%%brand%%', href: '%%origin%%/rss.xml' },
    body: {
      'data-page': 'article',
      'data-variante': 'allegee',
      'data-type-page': 'article',
      'data-landing': '',
      'data-outil': '',
    },
    bodyScripts: '<script src="assets/js/hcm.js?v=%%v%%" defer></script>',
    headerAncres: false,
    current: { top: { berita: 'true' } },
    article: {
      published: input.publishedDate,
      modified: new Date().toISOString().slice(0, 10),
      section: input.category,
    },
  };

  return {
    metaJson: JSON.stringify(metaObj, null, 2),
    htmlContent,
    fullTitle,
  };
}

/** Syncs all published berita-* articles into the /berita index page grid */
export async function syncBeritaIndexPage(actorEmail: string): Promise<void> {
  const beritaPage = await dbGet<{ html_content: string }>('SELECT html_content FROM pages WHERE slug = ?', ['berita']);
  if (!beritaPage) return;

  const rows = await dbAll<{
    slug: string;
    title: string;
    description: string;
    status: string;
    meta_json: string;
    html_content: string;
    updated_at: string;
    updated_by: string;
  }>("SELECT * FROM pages WHERE slug LIKE 'berita-%' AND status = 'published'");

  const articles = rows
    .map(extractArticleFromPage)
    .sort((a, b) => (a.publishedDate < b.publishedDate ? 1 : -1));

  const $ = cheerio.load(beritaPage.html_content, null, false);
  const $grid = $('[data-grille]').first();
  if (!$grid.length) return;

  const arrowSvg = '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M1 8h13M9 3l5 5-5 5" stroke="currentColor" stroke-width="1.6"/></svg>';
  $grid.empty();

  articles.forEach((a, idx) => {
    const catKey = a.category.toLowerCase().includes('kabar') ? 'kabar' : 'tips';
    const mins = estimateReadMinutes(a.bodyHtml);
    const delay = idx === 0 ? '' : ` style="--d:${(idx * 0.08).toFixed(2)}s"`;
    const sizeAttr = idx === 0 ? ' data-taille="g"' : '';
    const dateText = formatIndonesianDate(a.publishedDate);

    $grid.append(
      `<article class="actu" data-cat="${catKey}"${sizeAttr} data-reveal${delay}>
  <div class="actu__media"><img src="${escapeHtml(a.coverImage)}" alt="${escapeHtml(a.title)}" width="1584" height="1584" loading="lazy" decoding="async"><span class="actu__go" aria-hidden="true">${arrowSvg}</span></div>
  <p class="actu__vincent label"><span>${escapeHtml(a.category)}</span><time datetime="${escapeHtml(a.publishedDate)}">${dateText}</time><span>${mins} mnt</span></p>
  <p class="actu__meta"><span class="actu__cat">${escapeHtml(a.category)}</span><span>${mins} menit baca</span><time datetime="${escapeHtml(a.publishedDate)}">${dateText}</time></p>
  <h3 class="actu__t"><a href="${escapeHtml(a.slug)}" data-verbe="Baca artikel">${escapeHtml(a.title)}</a></h3>
  <p class="actu__ex">${escapeHtml(a.excerpt)}</p>
</article>\n`,
    );
  });

  $('[data-statut]').text(`${articles.length} artikel`);

  await dbRun(
    'UPDATE pages SET html_content = ?, updated_at = ?, updated_by = ? WHERE slug = ?',
    [$.html(), new Date().toISOString(), actorEmail, 'berita'],
  );
}
