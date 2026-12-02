import * as cheerio from 'cheerio';

export interface EditableBlock {
  index: number;
  tag: string;
  roleLabel: string;
  sectionId: string;
  sectionLabel: string;
  text: string;
  html: string;
  isRich: boolean;
  canUseRich: boolean;
  href?: string;
}

export interface EditableMedia {
  index: number;
  tag: 'img' | 'video';
  sectionLabel: string;
  src: string;
  alt: string;
}

export interface PageSectionSummary {
  id: string;
  label: string;
  blockCount: number;
}

const BLOCK_SELECTOR = [
  'h1',
  'h2',
  'h3',
  'h4',
  'p',
  'blockquote',
  'figcaption',
  'dt',
  'dd',
  'li > a',
  '.btn',
  '.carte__qui',
  '.carte__role',
  '.chiffre__v',
  '.chiffre__l',
  '.etape__t',
  'summary',
  '.faq__q',
  '.faq__r',
  '.ar-pn__titre',
].join(', ');

/** Allowed inline tags when saving rich-text contenteditable HTML */
const ALLOWED_INLINE = new Set(['strong', 'b', 'em', 'i', 'a', 'span', 'br', 'code']);

export function sanitizeInlineHtml(dirty: string): string {
  const $ = cheerio.load(`<div id="__wrap">${dirty}</div>`, null, false);
  const cleanNode = (el: cheerio.Cheerio<any>) => {
    el.contents().each((_i, node) => {
      if (node.type === 'tag') {
        const tag = (node as { tagName?: string }).tagName?.toLowerCase() || '';
        const $n = $(node);
        if (!ALLOWED_INLINE.has(tag)) {
          cleanNode($n);
          $n.replaceWith($n.contents());
          return;
        }
        // Keep only safe attributes
        const attrs = (node as { attribs?: Record<string, string> }).attribs || {};
        for (const attr of Object.keys(attrs)) {
          if (tag === 'a' && (attr === 'href' || attr === 'target' || attr === 'rel')) continue;
          if (tag === 'span' && attr === 'class') continue;
          $n.removeAttr(attr);
        }
        if (tag === 'a' && $n.attr('target') === '_blank' && !$n.attr('rel')) {
          $n.attr('rel', 'noopener');
        }
        cleanNode($n);
      }
    });
  };
  const $wrap = $('#__wrap');
  cleanNode($wrap);
  return ($wrap.html() || '').trim();
}

function getRoleLabel(tag: string, $el: cheerio.Cheerio<any>): string {
  const cls = $el.attr('class') || '';
  if (cls.includes('faq__q') || tag === 'summary') return 'Pertanyaan FAQ';
  if (cls.includes('faq__r')) return 'Jawaban FAQ';
  if (cls.includes('carte__qui')) return 'Nama Klien / Tokoh';
  if (cls.includes('carte__role')) return 'Jabatan / Brand';
  if (cls.includes('chiffre__v')) return 'Angka Statistik';
  if (cls.includes('chiffre__l')) return 'Keterangan Statistik';
  if (cls.includes('etape__t')) return 'Judul Langkah';
  if (cls.includes('btn')) return 'Tombol CTA';
  if (cls.includes('head__k') || cls.includes('label')) return 'Label Bagian';
  if (cls.includes('ar-pn__titre')) return 'Kartu Navigasi';
  if (tag === 'h1') return 'Judul Utama (H1)';
  if (tag === 'h2') return 'Judul Bagian (H2)';
  if (tag === 'h3') return 'Subjudul (H3)';
  if (tag === 'h4') return 'Subjudul Kecil (H4)';
  if (tag === 'blockquote') return 'Kutipan / Testimoni';
  if (tag === 'figcaption') return 'Keterangan Gambar';
  if (tag === 'dt') return 'Label Info';
  if (tag === 'dd') return 'Nilai Info';
  if (tag === 'a') return 'Link';
  return 'Paragraf';
}

function getSectionInfo($: cheerio.CheerioAPI, $el: cheerio.Cheerio<any>): { id: string; label: string } {
  const container = $el.closest('section, header.vd-haut, footer, aside.encart, div.sec');
  if (!container.length) return { id: 'sec-umum', label: 'Umum' };
  const idAttr = container.attr('id') || '';
  const heading = container.find('h1, h2, .head__t, .encart__t').first().text().replace(/\s+/g, ' ').trim();
  const kicker = container.find('.head__k, .label').first().text().replace(/\s+/g, ' ').trim();
  const label = heading
    ? heading.slice(0, 44) + (heading.length > 44 ? '…' : '')
    : kicker || idAttr || 'Bagian Halaman';
  const stableId = idAttr || `sec-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 24)}`;
  return { id: stableId, label };
}

function isSimpleInlineOnly($: cheerio.CheerioAPI, $el: cheerio.Cheerio<any>): boolean {
  const children = $el.find('*').toArray();
  if (children.length === 0) return true;
  return children.every((c) => {
    const t = (c as { tagName?: string }).tagName?.toLowerCase() || '';
    const cls = $(c).attr('class') || '';
    // Keep structural icon/arrow/decorative spans protected unless plain text/inline formatting
    if (cls.includes('etoile') || cls.includes('btn__arrow') || cls.includes('forme') || t === 'svg' || t === 'path') {
      return false;
    }
    return ALLOWED_INLINE.has(t);
  });
}

export function extractEditableContent(html: string): {
  blocks: EditableBlock[];
  media: EditableMedia[];
  sections: PageSectionSummary[];
  hasProse: boolean;
} {
  const $ = cheerio.load(html, null, false);
  const blocks: EditableBlock[] = [];
  const sectionsMap = new Map<string, PageSectionSummary>();
  const seen = new Set<object>();

  for (const el of $(BLOCK_SELECTOR).toArray()) {
    if (seen.has(el)) continue;
    const $el = $(el);

    if ($el.closest('[aria-hidden="true"]').length > 0) continue;
    if ($el.find('.mj__c, .hh__w').length > 0) continue;
    if ($el.parents().toArray().some((p) => seen.has(p))) continue;

    const text = $el.text().replace(/\s+/g, ' ').trim();
    if (!text) continue;

    seen.add(el);
    const tagName = (el as { tagName?: string }).tagName?.toLowerCase() || 'div';
    const sec = getSectionInfo($, $el);
    const simpleInline = isSimpleInlineOnly($, $el);
    const href = tagName === 'a' ? $el.attr('href') : undefined;

    if (!sectionsMap.has(sec.id)) {
      sectionsMap.set(sec.id, { id: sec.id, label: sec.label, blockCount: 0 });
    }
    sectionsMap.get(sec.id)!.blockCount++;

    blocks.push({
      index: blocks.length,
      tag: tagName,
      roleLabel: getRoleLabel(tagName, $el),
      sectionId: sec.id,
      sectionLabel: sec.label,
      text,
      html: simpleInline ? ($el.html() || '').trim() : text,
      isRich: simpleInline && $el.find('strong, b, em, i, a, span.baila, br').length > 0,
      canUseRich: simpleInline,
      href,
    });
  }

  const media: EditableMedia[] = [];
  $('img, video').each((_i, el) => {
    const $el = $(el);
    const tag = (el as { tagName?: string }).tagName?.toLowerCase() === 'video' ? 'video' : 'img';
    const src = $el.attr('src') || $el.attr('data-src') || $el.attr('poster') || '';
    if (!src) return;
    const sec = getSectionInfo($, $el);
    media.push({
      index: media.length,
      tag,
      sectionLabel: sec.label,
      src,
      alt: $el.attr('alt') || $el.attr('aria-label') || '',
    });
  });

  const hasProse = $('[data-prose], .prose').length > 0;
  return {
    blocks,
    media,
    sections: Array.from(sectionsMap.values()),
    hasProse,
  };
}

export interface BlockPatch {
  index: number;
  text?: string;
  html?: string;
  href?: string;
}

export interface MediaPatch {
  index: number;
  src: string;
  alt: string;
}

export function applyVisualEdits(
  html: string,
  blockUpdates: BlockPatch[] = [],
  mediaUpdates: MediaPatch[] = [],
): string {
  const $ = cheerio.load(html, null, false);
  const blockMap = new Map(blockUpdates.map((u) => [u.index, u]));
  const mediaMap = new Map(mediaUpdates.map((m) => [m.index, m]));
  const seen = new Set<object>();
  let idx = 0;

  for (const el of $(BLOCK_SELECTOR).toArray()) {
    if (seen.has(el)) continue;
    const $el = $(el);
    if ($el.closest('[aria-hidden="true"]').length > 0) continue;
    if ($el.find('.mj__c, .hh__w').length > 0) continue;
    if ($el.parents().toArray().some((p) => seen.has(p))) continue;
    const text = $el.text().replace(/\s+/g, ' ').trim();
    if (!text) continue;

    seen.add(el);
    const patch = blockMap.get(idx);
    if (patch) {
      const canUseRich = isSimpleInlineOnly($, $el);
      if (canUseRich && typeof patch.html === 'string') {
        $el.html(sanitizeInlineHtml(patch.html));
      } else if (typeof patch.text === 'string') {
        const currentNorm = $el.text().replace(/\s+/g, ' ').trim();
        if (patch.text !== currentNorm) {
          // Preserve trailing decorative spans like <span class="etoile"> or <span class="btn__arrow">
          const trailingProtected = $el.children('.etoile, .btn__arrow, svg').clone();
          if (trailingProtected.length > 0 && $el.children().length === trailingProtected.length) {
            $el.text(patch.text);
            $el.append(trailingProtected);
          } else {
            $el.text(patch.text);
          }
        }
      }
      if (typeof patch.href === 'string' && $el.attr('href') !== undefined) {
        $el.attr('href', patch.href);
      }
    }
    idx++;
  }

  let mIdx = 0;
  $('img, video').each((_i, el) => {
    const $el = $(el);
    const currentSrc = $el.attr('src') || $el.attr('data-src') || $el.attr('poster') || '';
    if (!currentSrc) return;
    const patch = mediaMap.get(mIdx);
    if (patch) {
      const nextSrc = patch.src.trim();
      if (nextSrc && nextSrc !== currentSrc) {
        if ($el.attr('src')) $el.attr('src', nextSrc);
        if ($el.attr('data-src')) $el.attr('data-src', nextSrc);
        if ($el.attr('poster') && $el.is('video')) $el.attr('poster', nextSrc);
        if ($el.attr('srcset')) $el.removeAttr('srcset');
        if ($el.attr('data-srcset')) $el.removeAttr('data-srcset');
      }
      if ($el.is('img')) {
        $el.attr('alt', patch.alt ?? '');
      } else if (patch.alt) {
        $el.attr('aria-label', patch.alt);
      }
    }
    mIdx++;
  });

  return $.html();
}

/** Injects a new heading / paragraph / quote block inside the first .prose container */
export function appendProseBlock(
  html: string,
  kind: 'h2' | 'h3' | 'p' | 'blockquote',
  text: string,
): string {
  const $ = cheerio.load(html, null, false);
  const prose = $('[data-prose], .prose').first();
  if (!prose.length) {
    throw new Error('Halaman ini tidak memiliki container .prose untuk menambah blok artikel.');
  }
  const cleanText = text.trim();
  if (!cleanText) throw new Error('Teks blok baru tidak boleh kosong.');

  if (kind === 'h2') {
    const slugId = cleanText.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    prose.append(`<h2 id="${slugId}">${cheerio.load('')('<div>').text(cleanText).html()}</h2>`);
  } else if (kind === 'h3') {
    prose.append(`<h3>${cheerio.load('')('<div>').text(cleanText).html()}</h3>`);
  } else if (kind === 'blockquote') {
    prose.append(`<blockquote><p>${cheerio.load('')('<div>').text(cleanText).html()}</p></blockquote>`);
  } else {
    prose.append(`<p>${cheerio.load('')('<div>').text(cleanText).html()}</p>`);
  }
  return $.html();
}

/** Injects data-cms-block attributes for interactive click-to-edit inside Live Preview */
export function annotateForPreview(html: string): string {
  const $ = cheerio.load(html, null, false);
  const seen = new Set<object>();
  let idx = 0;

  for (const el of $(BLOCK_SELECTOR).toArray()) {
    if (seen.has(el)) continue;
    const $el = $(el);
    if ($el.closest('[aria-hidden="true"]').length > 0) continue;
    if ($el.find('.mj__c, .hh__w').length > 0) continue;
    if ($el.parents().toArray().some((p) => seen.has(p))) continue;
    const text = $el.text().replace(/\s+/g, ' ').trim();
    if (!text) continue;

    seen.add(el);
    $el.attr('data-cms-block', String(idx));
    idx++;
  }

  let mIdx = 0;
  $('img, video').each((_i, el) => {
    const $el = $(el);
    const currentSrc = $el.attr('src') || $el.attr('data-src') || $el.attr('poster') || '';
    if (!currentSrc) return;
    $el.attr('data-cms-media', String(mIdx));
    mIdx++;
  });

  return $.html();
}
