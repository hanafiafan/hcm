import * as cheerio from 'cheerio';
import { sanitizeInlineHtml } from './html-blocks.ts';

export interface FaqItem {
  question: string;
  answerHtml: string;
  open?: boolean;
}

export interface TestimonialItem {
  name: string;
  role: string;
  quote: string;
  image: string;
  badge: string;
  linkText: string;
  linkHref: string;
}

export interface TeamMemberItem {
  name: string;
  role: string;
  division: string;
  bio: string;
  photo: string;
  tags: string[];
}

export interface PartnerLogoItem {
  src: string;
  alt: string;
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function extractFaqs(html: string): FaqItem[] {
  const $ = cheerio.load(html, null, false);
  const items: FaqItem[] = [];
  $('details.qa').each((_i, el) => {
    const $d = $(el);
    const $sum = $d.find('summary').first().clone();
    $sum.find('.qa__ico').remove();
    const question = $sum.text().replace(/\s+/g, ' ').trim();
    const $ans = $d.find('.qa__a').first();
    const answerHtml = ($ans.html() || '').trim();
    if (!question) return;
    items.push({
      question,
      answerHtml,
      open: $d.attr('open') !== undefined,
    });
  });
  return items;
}

export function applyFaqs(html: string, metaJsonStr: string, items: FaqItem[]): { html: string; metaJson: string } {
  const $ = cheerio.load(html, null, false);
  const firstQa = $('details.qa').first();
  if (!firstQa.length) {
    throw new Error('Halaman ini belum memiliki section FAQ (<details class="qa">).');
  }
  const container = firstQa.parent();
  const groupName = firstQa.attr('name') || 'faq';

  container.find('details.qa').remove();
  items.forEach((item, idx) => {
    const q = item.question.trim();
    if (!q) return;
    let ansHtml = (item.answerHtml || '').trim();
    if (!ansHtml.startsWith('<p>') && !ansHtml.startsWith('<ul') && !ansHtml.startsWith('<ol')) {
      ansHtml = `<p>${sanitizeInlineHtml(ansHtml)}</p>`;
    }
    const openAttr = idx === 0 && item.open !== false ? ' open' : item.open ? ' open' : '';
    container.append(
      `<details class="qa" name="${escapeHtml(groupName)}"${openAttr}><summary>${escapeHtml(q)}<span class="qa__ico" aria-hidden="true"></span></summary><div class="qa__a">${ansHtml}</div></details>\n`,
    );
  });

  // Sync FAQPage JSON-LD in meta_json if present
  let nextMetaStr = metaJsonStr;
  try {
    const meta = JSON.parse(metaJsonStr) as { jsonld?: string[] };
    if (Array.isArray(meta.jsonld)) {
      meta.jsonld = meta.jsonld.map((entry) => {
        try {
          const parsed = JSON.parse(entry) as { '@type'?: string; mainEntity?: unknown[] };
          if (parsed['@type'] === 'FAQPage') {
            parsed.mainEntity = items
              .filter((x) => x.question.trim())
              .map((x) => {
                const plainAns = cheerio.load(`<div>${x.answerHtml}</div>`, null, false)('div').text().replace(/\s+/g, ' ').trim();
                return {
                  '@type': 'Question',
                  name: x.question.trim(),
                  acceptedAnswer: {
                    '@type': 'Answer',
                    text: plainAns,
                  },
                };
              });
            return JSON.stringify(parsed, null, 1);
          }
        } catch {
          // ignore non-JSON entries
        }
        return entry;
      });
      nextMetaStr = JSON.stringify(meta, null, 2);
    }
  } catch {
    // keep existing meta_json
  }

  return { html: $.html(), metaJson: nextMetaStr };
}

export function extractTestimonials(html: string): TestimonialItem[] {
  const $ = cheerio.load(html, null, false);
  const items: TestimonialItem[] = [];

  $('.carte .carte__item').each((_i, el) => {
    const $item = $(el);
    const name = $item.find('.carte__who').text().replace(/\s+/g, ' ').trim();
    const role = $item.find('.carte__role').text().replace(/\s+/g, ' ').trim() || $item.find('.carte__lieu').text().replace(/\s+/g, ' ').trim();
    const $q = $item.find('blockquote.carte__q p').first().clone();
    $q.find('.carte__gm').remove();
    const quote = $q.text().replace(/\s+/g, ' ').trim();
    const $img = $item.find('.vignette img').first();
    const image = $img.attr('data-src') || $img.attr('src') || 'assets/img/hcm/skincare-1.jpg';
    const $badge = $item.find('.vignette__l').first().clone();
    $badge.find('.etoile').remove();
    const badge = $badge.text().replace(/\s+/g, ' ').trim() || 'Klien';
    const $link = $item.find('.carte__lien').first();
    const linkText = $link.text().replace(/\s+/g, ' ').trim() || 'Lihat portofolio';
    const linkHref = $link.attr('href') || 'portofolio';

    items.push({ name, role, quote, image, badge, linkText, linkHref });
  });

  return items;
}

export function applyTestimonials(html: string, items: TestimonialItem[]): string {
  const $ = cheerio.load(html, null, false);
  const $indexList = $('.nouvelles__index').first();
  const $carte = $('.carte').first();
  if (!$indexList.length || !$carte.length) {
    throw new Error('Section testimoni (.nouvelles__index / .carte) tidak ditemukan di halaman ini.');
  }

  const arrowSvg = '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M1 8h13M9 3l5 5-5 5" stroke="currentColor" stroke-width="1.6"/></svg>';
  const cleanItems = items.filter((t) => t.name.trim() && t.quote.trim());
  if (cleanItems.length === 0) {
    throw new Error('Minimal harus ada 1 testimoni.');
  }

  const totalPad = String(cleanItems.length).padStart(2, '0');
  $indexList.empty();
  $carte.empty();

  cleanItems.forEach((t, idx) => {
    const numPad = String(idx + 1).padStart(2, '0');
    const isFirst = idx === 0;
    const imgSrc = t.image.trim() || 'assets/img/hcm/skincare-1.jpg';
    const nameParts = t.name.trim().split(/\s+/);
    const lastWord = nameParts.pop() || '';
    const leadName = nameParts.join(' ');
    const nameHtml = leadName
      ? `${escapeHtml(leadName)} <span class="nw">${escapeHtml(lastWord)}<span class="etoile" aria-hidden="true"></span></span>`
      : `<span class="nw">${escapeHtml(lastWord)}<span class="etoile" aria-hidden="true"></span></span>`;

    $indexList.append(
      `<li><button class="nouvelles__nom" type="button" data-carte-to="${idx}" aria-controls="tem-${idx}" aria-current="${isFirst ? 'true' : 'false'}"><span class="nouvelles__vis" aria-hidden="true"><img data-tard sizes="120px" data-src="${escapeHtml(imgSrc)}" alt="" width="720" height="900" loading="lazy" decoding="async"></span><span class="nouvelles__num label tnum">${numPad}</span><span class="nouvelles__client">${nameHtml}</span><span class="nouvelles__sub label">${escapeHtml(t.role.trim())}</span></button></li>\n`,
    );

    $carte.append(
      `<div class="carte__item${isFirst ? ' is-on' : ''}" id="tem-${idx}" role="group" aria-roledescription="testimoni" aria-label="${idx + 1} dari ${cleanItems.length}">
        <div class="carte__media"><div class="vignette" aria-hidden="true"><img data-tard data-src="${escapeHtml(imgSrc)}" alt="" width="720" height="900" loading="lazy" decoding="async"><span class="vignette__l">${escapeHtml(t.badge || 'Klien')}<span class="etoile"></span></span></div></div>
        <div class="carte__meta"><p class="carte__lieu label">${escapeHtml(t.role.trim())}</p></div>
        <blockquote class="carte__q carte__q--long"><p><span class="carte__gm">«&#8239;</span>${escapeHtml(t.quote.trim())}<span class="carte__gm">&#8239;»</span></p></blockquote>
        <div class="carte__sig">
          <span class="carte__id">
            <span class="carte__who">${escapeHtml(t.name.trim())}</span>
            <span class="carte__role">${escapeHtml(t.role.trim())}</span>
          </span>
          <a class="lnk carte__lien" href="${escapeHtml(t.linkHref || 'portofolio')}">${escapeHtml(t.linkText || 'Lihat portofolio')}${arrowSvg}</a>
        </div>
      </div>\n`,
    );
  });

  $('.nouvelles__sur').text(` / ${totalPad}`);
  $('[data-carte-n]').text('01');

  return $.html();
}

export function extractTeamMembers(html: string): TeamMemberItem[] {
  const $ = cheerio.load(html, null, false);
  const items: TeamMemberItem[] = [];
  $('.lyr__item').each((_i, el) => {
    const $el = $(el);
    const $badge = $el.find('.lyr__badge').first();
    const name = $el.find('.lyr__n').first().text().trim() || $badge.attr('data-n') || '';
    const role = $el.find('.lyr__r').first().text().trim() || $badge.attr('data-r') || '';
    const division = $el.find('.lyr__t').first().text().trim() || 'HCM';
    const bio = $el.find('.lyr__bio').first().text().trim() || $badge.attr('data-bio') || '';
    const photo = $el.find('.lyr__photo img').first().attr('src') || 'assets/img/hcm/tim-1.jpg';
    const tags = $el.find('.lyr__tag').toArray().map((t) => $(t).text().trim()).filter(Boolean);
    if (name) items.push({ name, role, division, bio, photo, tags });
  });
  return items;
}

export function applyTeamMembers(html: string, items: TeamMemberItem[]): string {
  const $ = cheerio.load(html, null, false);
  const $cards = $('.lyr__item');
  $cards.each((i, el) => {
    const data = items[i];
    if (!data) return;
    const $el = $(el);
    const $badge = $el.find('.lyr__badge').first();
    $badge.attr('aria-label', `${data.name}, ${data.role}`);
    $badge.attr('data-n', data.name);
    $badge.attr('data-r', data.role);
    $badge.attr('data-bio', data.bio);

    const $img = $el.find('.lyr__photo img').first();
    $img.attr('src', data.photo);
    $img.attr('alt', `Foto ${data.name}`);

    $el.find('.lyr__n').first().text(data.name);
    $el.find('.lyr__r').first().text(data.role);
    $el.find('.lyr__t').first().text(data.division);
    $el.find('.lyr__bn').first().text(data.name);
    $el.find('.lyr__br').first().text(data.role);
    $el.find('.lyr__bio').first().text(data.bio);

    const $tags = $el.find('.lyr__tags').first();
    if ($tags.length && data.tags.length > 0) {
      $tags.html(data.tags.map((t) => `<span class="lyr__tag">${escapeHtml(t)}</span>`).join(''));
    }
  });
  return $.html();
}

export function extractPartnerLogos(html: string): PartnerLogoItem[] {
  const $ = cheerio.load(html, null, false);
  const items: PartnerLogoItem[] = [];
  const $ul = $('ul.logos').first();
  if (!$ul.length) return items;

  $ul.find('> li img').each((_i, img) => {
    const src = $(img).attr('src') || '';
    if (src) items.push({ src, alt: $(img).attr('alt') || '' });
  });
  const tplHtml = $ul.find('template').html() || '';
  if (tplHtml) {
    const $tpl = cheerio.load(tplHtml, null, false);
    $tpl('li img').each((_i, img) => {
      const src = $tpl(img).attr('src') || '';
      if (src) items.push({ src, alt: $tpl(img).attr('alt') || '' });
    });
  }
  return items;
}

export function applyPartnerLogos(html: string, items: PartnerLogoItem[]): string {
  const $ = cheerio.load(html, null, false);
  const $ul = $('ul.logos').first();
  if (!$ul.length) throw new Error('Daftar logo mitra (ul.logos) tidak ditemukan.');

  const clean = items.filter((l) => l.src.trim());
  if (clean.length === 0) throw new Error('Minimal harus ada 1 logo mitra.');

  const primary = clean.slice(0, 9);
  const extra = clean.slice(9);

  const primaryHtml = primary
    .map((l) => `<li data-une><img src="${escapeHtml(l.src.trim())}" alt="${escapeHtml(l.alt.trim())}" width="360" height="120" loading="lazy"></li>`)
    .join('\n');
  const extraHtml = extra.length
    ? `\n<template>\n${extra
        .map((l) => `<li><img src="${escapeHtml(l.src.trim())}" alt="${escapeHtml(l.alt.trim())}" width="360" height="120" loading="lazy"></li>`)
        .join('\n')}\n</template>`
    : '';

  $ul.html(`\n${primaryHtml}${extraHtml}\n`);
  return $.html();
}
