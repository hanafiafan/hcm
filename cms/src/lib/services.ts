import * as cheerio from 'cheerio';
import { applyPartnerLogos, extractPartnerLogos } from './structured.ts';

export interface ServiceSubItem {
  name: string;
  description: string;
  caseHref: string;
  caseLocation: string;
  caseClient: string;
  caseImage: string;
}

export interface ServiceOutcomeItem {
  title: string;
  description: string;
}

export interface ServicePageData {
  slug: string;
  status?: string;
  title: string;
  leadHtml: string;
  leadText: string;
  heroVideo: string;
  offerChapo: string;
  offerSide: string;
  subItems: ServiceSubItem[];
  outcomes: ServiceOutcomeItem[];
  updatedAt: string;
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export function extractServicePage(row: {
  slug: string;
  status?: string;
  html_content: string;
  updated_at: string;
}): ServicePageData {
  const $ = cheerio.load(row.html_content, null, false);
  const $h1 = $('h1.vd-haut__t').first().clone();
  $h1.find('.forme, .etoile').remove();
  const title = $h1.text().replace(/\s+/g, ' ').trim();
  const leadHtml = ($('p.vd-haut__p').first().html() || '').trim();
  const leadText = $('p.vd-haut__p').first().text().replace(/\s+/g, ' ').trim();
  const heroVideo = $('.vd-haut__carre video source').first().attr('src') || '';

  const offerChapo = $('.exc-of__chapo').first().text().replace(/\s+/g, ' ').trim();
  const offerSide = $('.head__side .head__i').first().text().replace(/\s+/g, ' ').trim();

  const subItems: ServiceSubItem[] = [];
  const $btns = $('.exc-of__btn');
  const $bodies = $('.exc-of__corps');
  const $projects = $('.exc-of__projet');

  $btns.each((i, el) => {
    const name = $(el).find('.exc-of__nom').text().replace(/\s+/g, ' ').trim();
    const description = $bodies.eq(i).find('p').text().replace(/\s+/g, ' ').trim();
    const $proj = $projects.eq(i);
    subItems.push({
      name,
      description,
      caseHref: $proj.attr('href') || '',
      caseLocation: $proj.find('.exc-of__lieu').text().trim(),
      caseClient: $proj.find('.exc-of__client').text().trim(),
      caseImage: $proj.find('.exc-of__img img').attr('src') || 'assets/img/hcm/skincare-1.jpg',
    });
  });

  const outcomes: ServiceOutcomeItem[] = [];
  $('.ag-valeurs .row').each((_i, el) => {
    const $r = $(el);
    const t = $r.find('.ecriture__encre-in').text().trim() || $r.find('.row__t').text().trim();
    const d = $r.find('.row__d').text().trim();
    if (t) outcomes.push({ title: t, description: d });
  });

  return {
    slug: row.slug,
    status: row.status || 'published',
    title,
    leadHtml,
    leadText,
    heroVideo,
    offerChapo,
    offerSide,
    subItems,
    outcomes,
    updatedAt: row.updated_at,
  };
}

export function applyServicePageEdits(
  html: string,
  metaJsonStr: string,
  data: Omit<ServicePageData, 'slug' | 'status' | 'leadHtml' | 'updatedAt'>,
  syncLogosFromHtml?: string,
): { htmlContent: string; metaJson: string } {
  const $ = cheerio.load(html, null, false);

  const $h1 = $('h1.vd-haut__t').first();
  const $badge = $h1.find('.forme, .etoile').first().clone();
  $h1.text(data.title.trim());
  if ($badge.length) $h1.append($badge);

  $('p.vd-haut__p').first().text(data.leadText.trim());
  if (data.heroVideo.trim()) {
    $('.vd-haut__carre video source').first().attr('src', data.heroVideo.trim());
  }

  if ($('.exc-of__chapo').length) $('.exc-of__chapo').first().text(data.offerChapo.trim());
  if ($('.head__side .head__i').length) $('.head__side .head__i').first().text(data.offerSide.trim());

  const $btns = $('.exc-of__btn');
  const $bodies = $('.exc-of__corps');
  const $projects = $('.exc-of__projet');

  data.subItems.forEach((item, i) => {
    if ($btns.eq(i).length) $btns.eq(i).find('.exc-of__nom').text(item.name.trim());
    if ($bodies.eq(i).length) $bodies.eq(i).find('.exc-of__in p').text(item.description.trim());
    const $proj = $projects.eq(i);
    if ($proj.length) {
      if (item.caseHref.trim()) $proj.attr('href', item.caseHref.trim());
      $proj.find('.exc-of__lieu').text(item.caseLocation.trim());
      $proj.find('.exc-of__client').text(item.caseClient.trim());
      if (item.caseImage.trim()) $proj.find('.exc-of__img img').attr('src', item.caseImage.trim());
    }
  });

  $('.ag-valeurs .row').each((i, el) => {
    const out = data.outcomes[i];
    if (!out) return;
    const $r = $(el);
    $r.find('.ecriture__fantome').attr('data-mot', out.title.trim());
    $r.find('.ecriture__encre-in').text(out.title.trim());
    $r.find('.row__d').text(out.description.trim());
  });

  let nextHtml = $.html();
  if (syncLogosFromHtml) {
    const logos = extractPartnerLogos(syncLogosFromHtml);
    if (logos.length > 0 && $('ul.logos').length) {
      nextHtml = applyPartnerLogos(nextHtml, logos);
    }
  }

  let nextMetaStr = metaJsonStr;
  try {
    const meta = JSON.parse(metaJsonStr) as Record<string, any>;
    meta.description = data.leadText.trim();
    if (meta.og) meta.og.description = data.leadText.trim();
    nextMetaStr = JSON.stringify(meta, null, 2);
  } catch {
    // ignore
  }

  return { htmlContent: nextHtml, metaJson: nextMetaStr };
}
