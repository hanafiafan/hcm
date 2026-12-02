import * as cheerio from 'cheerio';

export interface HomeHeroData {
  lead: string;
  word1: string;
  connector: string;
  word2: string;
  manifest: string;
  bailaWords: string;
  showreelPoster: string;
  showreelDesktop: string;
  showreelMobile: string;
  aboutHeading: string;
  aboutLead: string;
  aboutBody: string;
  tags: { label: string; value: string }[];
  stats: { prefix: string; count: string; label: string }[];
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function charSpans(word: string, startIdx: number): { html: string; nextIdx: number } {
  let idx = startIdx;
  const html = Array.from(word)
    .map((ch) => `<span class="mj__c" style="--r:${idx++}">${escapeHtml(ch)}</span>`)
    .join('');
  return { html, nextIdx: idx };
}

export function extractHomeHero(html: string): HomeHeroData {
  const $ = cheerio.load(html, null, false);
  const lead = $('.mj__cadre--titre .mj__lead').first().text().trim() || 'HAN Creative Marketing';
  const $l1Ms = $('.mj__cadre--titre .mj__l1 .mj__m');
  const word1 = $l1Ms.eq(0).text().trim() || 'growth';
  const connector = $l1Ms.eq(1).text().trim() || '&';
  const word2 = $('.mj__cadre--titre .mj__l2 .mj__m').first().text().trim() || 'creative';

  const manifest = $('.hh__manif .hh__phr').first().text().replace(/\s+/g, ' ').trim();
  const bailaList = $('.hh__manif .baila')
    .toArray()
    .map((el) => $(el).text().trim())
    .filter(Boolean);

  const $reel = $('video.hh__reel').first();
  const showreelPoster = $reel.attr('poster') || 'assets/video/showreel-hcm.webp';
  const sources = $reel.find('source').toArray();
  const showreelMobile = $(sources[0]).attr('src') || 'assets/video/showreel-hcm-720.mp4';
  const showreelDesktop = $(sources[1]).attr('src') || $(sources[0]).attr('src') || 'assets/video/showreel-hcm.mp4';

  const $aboutH = $('#t-agence').first().clone();
  $aboutH.find('.etoile').remove();
  const aboutHeading = $aboutH.text().replace(/\s+/g, ' ').trim();
  const aboutLead = $('.sensee__lead').first().text().replace(/\s+/g, ' ').trim();
  const aboutBody = $('.sensee__p').first().text().replace(/\s+/g, ' ').trim();

  const tags: { label: string; value: string }[] = [];
  $('.ag-tags .ag-tag').each((_i, el) => {
    tags.push({
      label: $(el).find('.ag-tag__r').text().trim(),
      value: $(el).find('.ag-tag__n').text().trim(),
    });
  });

  const stats: { prefix: string; count: string; label: string }[] = [];
  $('.sensee__chiffres .sc').each((_i, el) => {
    const $sc = $(el);
    const prefix = $sc.find('.sc__plus').text().trim();
    const count = $sc.find('[data-count]').attr('data-count') || $sc.find('[data-count]').text().trim();
    const label = $sc.find('.sc__l').text().trim() || $sc.find('dt').text().trim();
    stats.push({ prefix, count, label });
  });

  return {
    lead,
    word1,
    connector,
    word2,
    manifest,
    bailaWords: bailaList.join(', '),
    showreelPoster,
    showreelDesktop,
    showreelMobile,
    aboutHeading,
    aboutLead,
    aboutBody,
    tags,
    stats,
  };
}

export function applyHomeHero(html: string, data: HomeHeroData): string {
  const $ = cheerio.load(html, null, false);

  // 1. Hero title blocks
  const w2Main = charSpans(data.word2.trim(), data.word1.trim().length + 1);
  $('.mj__cadre--titre .mj__lead').text(data.lead.trim());
  const $l1Title = $('.mj__cadre--titre .mj__l1').first();
  $l1Title.html(
    `<span class="mj__m">${escapeHtml(data.word1.trim())}</span> <span class="mj__trou"></span> <span class="mj__m">${escapeHtml(data.connector.trim())}</span>`,
  );
  $('.mj__cadre--titre .mj__l2 .mj__m').first().html(w2Main.html);

  // Phantom layer
  $('.mj__fantome .mj__lead').text(data.lead.trim());
  const $fanMs = $('.mj__fantome .mj__l1 > .mj__m');
  $fanMs.eq(0).text(data.word1.trim());
  $fanMs.eq(1).text(data.connector.trim());
  $('.mj__fantome .mj__l2 .mj__m').first().html(w2Main.html);

  // Curtain copy (.mj__copie)
  $('.mj__copie .mj__lead').text(data.lead.trim());
  const w1Copie = charSpans(data.word1.trim(), 0);
  const connCopie = charSpans(data.connector.trim(), w1Copie.nextIdx);
  const w2Copie = charSpans(data.word2.trim(), connCopie.nextIdx);
  $('.mj__copie .mj__l1').html(
    `<span class="mj__m">${w1Copie.html}</span> <span class="mj__trou"></span> <span class="mj__m">${connCopie.html}</span>`,
  );
  $('.mj__copie .mj__l2 .mj__m').first().html(w2Copie.html);

  // 2. Manifest sentence split by words, preserving baila highlights
  const bailaSet = new Set(
    data.bailaWords
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean),
  );
  const words = data.manifest.trim().split(/\s+/).filter(Boolean);
  const phrHtml = words
    .map((w) => {
      const bare = w.toLowerCase().replace(/[.,!?;:]+$/, '');
      const isBaila = bailaSet.has(w.toLowerCase()) || bailaSet.has(bare);
      return `<span class="hh__w">${isBaila ? `<span class="baila">${escapeHtml(w)}</span>` : escapeHtml(w)}</span>`;
    })
    .join(' ');
  $('.hh__manif .hh__phr').html(phrHtml);

  // 3. Showreel video
  const $reel = $('video.hh__reel').first();
  if ($reel.length) {
    $reel.attr('poster', data.showreelPoster.trim());
    const sources = $reel.find('source').toArray();
    if (sources[0]) $(sources[0]).attr('src', data.showreelMobile.trim() || data.showreelDesktop.trim());
    if (sources[1]) $(sources[1]).attr('src', data.showreelDesktop.trim());
  }

  // 4. About & Stats
  if (data.aboutHeading.trim()) {
    const parts = data.aboutHeading.trim().split(/\s+/);
    const last = parts.pop() || '';
    const leadTxt = parts.join(' ');
    $('#t-agence').html(
      `${leadTxt ? escapeHtml(leadTxt) + ' ' : ''}<span class="baila">${escapeHtml(last)}</span><span class="etoile" aria-hidden="true"></span>`,
    );
  }
  $('.sensee__lead').first().text(data.aboutLead.trim());
  $('.sensee__p').first().text(data.aboutBody.trim());

  $('.ag-tags .ag-tag').each((i, el) => {
    const t = data.tags[i];
    if (!t) return;
    $(el).find('.ag-tag__r').text(t.label);
    $(el).find('.ag-tag__n').text(t.value);
  });

  const $dl = $('.sensee__chiffres').first();
  if ($dl.length && data.stats.length > 0) {
    $dl.html(
      data.stats
        .map((s) => {
          const plusHtml = s.prefix.trim()
            ? `<span class="sc__plus" aria-hidden="true">${escapeHtml(s.prefix.trim())}</span><span class="sr-only">lebih dari </span>`
            : '';
          return `<div class="sc"><dt class="sr-only">${escapeHtml(s.label)}</dt><dd><span class="sc__n">${plusHtml}<span data-count="${escapeHtml(s.count)}">${escapeHtml(s.count)}</span></span><span class="sc__l label" aria-hidden="true">${escapeHtml(s.label)}</span></dd></div>`;
        })
        .join('\n        '),
    );
  }

  return $.html();
}
