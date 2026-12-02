import type { APIRoute } from 'astro';
import { getSessionUser } from '../../../../lib/auth';
import { dbGet } from '../../../../lib/db';
import { annotateForPreview, applyVisualEdits, type BlockPatch, type MediaPatch } from '../../../../lib/html-blocks';
import { fillTokens, getSiteConfig } from '../../../../lib/tokens';

async function renderPreviewHtml(
  slug: string,
  overrideHtml?: string,
  blockPatches?: BlockPatch[],
  mediaPatches?: MediaPatch[],
): Promise<Response> {
  const row = await dbGet<{ meta_json: string; html_content: string; title: string }>(
    'SELECT meta_json, html_content, title FROM pages WHERE slug = ?',
    [slug],
  );
  if (!row) return new Response('Halaman tidak ditemukan', { status: 404 });

  const site = await getSiteConfig();
  const meta = JSON.parse(fillTokens(row.meta_json, site)) as {
    title?: string;
    stylesheets?: string[];
    body?: Record<string, string>;
  };

  let rawHtml = typeof overrideHtml === 'string' ? overrideHtml : row.html_content;
  if (blockPatches || mediaPatches) {
    rawHtml = applyVisualEdits(rawHtml, blockPatches || [], mediaPatches || []);
  }
  const filledMain = fillTokens(rawHtml, site);
  const annotatedMain = annotateForPreview(filledMain);

  const styles = (meta.stylesheets || ['assets/css/hcm.css'])
    .map((href) => `<link rel="stylesheet" href="/${href.replace(/^\/+/, '')}">`)
    .join('\n');

  const bodyAttrs = Object.entries(meta.body || {})
    .map(([k, v]) => `${k}="${String(v).replace(/"/g, '&quot;')}"`)
    .join(' ');

  const fontFaces = [
    ['Cabinet Grotesk', 'CabinetGrotesk-300', 300],
    ['Cabinet Grotesk', 'CabinetGrotesk-400', 400],
    ['Cabinet Grotesk', 'CabinetGrotesk-500', 500],
    ['Cabinet Grotesk', 'CabinetGrotesk-700', 700],
    ['Cabinet Grotesk', 'CabinetGrotesk-800', 800],
    ['Cabinet Grotesk', 'CabinetGrotesk-900', 900],
    ['Clash Display', 'ClashDisplay-600', 600],
  ]
    .map(
      ([fam, file, w]) =>
        `@font-face{font-family:"${fam}";src:url("/assets/fonts/${file}.woff2") format("woff2");font-weight:${w};font-style:normal;font-display:swap}`,
    )
    .concat(`@font-face{font-family:"Baila";src:url("/assets/fonts/Baila-Regular.woff2") format("woff2");font-weight:400;font-style:normal;font-display:swap}`)
    .join('');

  const html = `<!DOCTYPE html>
<html lang="id" class="js">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <base href="/" />
  <title>Preview: ${meta.title || row.title}</title>
  <style>${fontFaces}</style>
  ${styles}
  <style>
    /* Ensure reveal elements & lazy images are immediately visible in editor preview */
    [data-reveal] { opacity: 1 !important; transform: none !important; }
    .hh__rideau { display: none !important; }
    [data-cms-block], [data-cms-media] { cursor: pointer; transition: outline-color .15s, box-shadow .15s; }
    [data-cms-block]:hover, [data-cms-media]:hover {
      outline: 2px dashed #FF2FA9 !important;
      outline-offset: 4px;
    }
    .cms-active-hl, [data-cms-block][contenteditable="true"]:focus {
      outline: 3px solid #FF2FA9 !important;
      outline-offset: 4px;
      box-shadow: 0 0 0 6px rgba(255, 47, 169, 0.22) !important;
    }
    body.cms-inline-on [data-cms-block]:hover::after {
      content: "Klik untuk ketik langsung";
      position: fixed; bottom: 12px; left: 12px; z-index: 9999;
      background: #1730fc; color: #fff; font: 600 11px/1.2 system-ui, sans-serif;
      padding: 6px 10px; border-radius: 99px; box-shadow: 0 4px 12px rgba(0,0,0,.25);
      pointer-events: none;
    }
  </style>
</head>
<body ${bodyAttrs}>
  ${annotatedMain}
  <script>
    window.__cmsInlineEdit = false;

    // Hydrate lazy data-src images immediately in preview
    document.querySelectorAll('img[data-src]').forEach(function (img) {
      if (img.dataset.srcset) img.srcset = img.dataset.srcset;
      img.src = img.dataset.src;
    });

    // Prevent links from navigating away inside preview; instead select or inline-edit the block
    document.addEventListener('click', function (e) {
      var mediaEl = e.target.closest('[data-cms-media]');
      if (mediaEl) {
        e.preventDefault();
        e.stopPropagation();
        window.parent.postMessage({ type: 'cms-select-media', index: Number(mediaEl.dataset.cmsMedia) }, '*');
        return;
      }
      var blockEl = e.target.closest('[data-cms-block]');
      if (blockEl) {
        e.preventDefault();
        e.stopPropagation();
        var idx = Number(blockEl.dataset.cmsBlock);
        window.parent.postMessage({ type: 'cms-select-block', index: idx, inlineActive: window.__cmsInlineEdit }, '*');
        if (window.__cmsInlineEdit) {
          if (blockEl.getAttribute('contenteditable') !== 'true') {
            blockEl.setAttribute('contenteditable', 'true');
            blockEl.dataset.cmsEditing = '1';
          }
          blockEl.focus();
        }
        return;
      }
      if (e.target.closest('a')) e.preventDefault();
    }, true);

    document.addEventListener('input', function (e) {
      var blockEl = e.target.closest('[data-cms-block]');
      if (!blockEl || !window.__cmsInlineEdit) return;
      window.parent.postMessage({
        type: 'cms-inline-edited',
        index: Number(blockEl.dataset.cmsBlock),
        html: blockEl.innerHTML,
        text: blockEl.textContent
      }, '*');
    });

    // Real-time patch updates from parent editor
    window.addEventListener('message', function (e) {
      var msg = e.data || {};
      if (msg.type === 'cms-set-inline-edit') {
        window.__cmsInlineEdit = !!msg.enabled;
        document.body.classList.toggle('cms-inline-on', window.__cmsInlineEdit);
        if (!window.__cmsInlineEdit) {
          document.querySelectorAll('[data-cms-editing]').forEach(function (el) {
            el.removeAttribute('contenteditable');
            delete el.dataset.cmsEditing;
          });
        }
      } else if (msg.type === 'cms-patch-block') {
        var el = document.querySelector('[data-cms-block="' + msg.index + '"]');
        if (el && document.activeElement !== el) {
          if (typeof msg.html === 'string' && msg.canUseRich) el.innerHTML = msg.html;
          else if (typeof msg.text === 'string') el.textContent = msg.text;
        }
      } else if (msg.type === 'cms-patch-media') {
        var m = document.querySelector('[data-cms-media="' + msg.index + '"]');
        if (m && msg.src) {
          if (m.tagName === 'IMG') { m.src = msg.src; if (typeof msg.alt === 'string') m.alt = msg.alt; }
        }
      } else if (msg.type === 'cms-highlight-block') {
        document.querySelectorAll('.cms-active-hl').forEach(function (x) { x.classList.remove('cms-active-hl'); });
        var target = document.querySelector('[data-cms-block="' + msg.index + '"]');
        if (target) {
          target.classList.add('cms-active-hl');
          target.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      } else if (msg.type === 'cms-highlight-media') {
        document.querySelectorAll('.cms-active-hl').forEach(function (x) { x.classList.remove('cms-active-hl'); });
        var mTarget = document.querySelector('[data-cms-media="' + msg.index + '"]');
        if (mTarget) {
          mTarget.classList.add('cms-active-hl');
          mTarget.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }
    });
  </script>
</body>
</html>`;

  return new Response(html, {
    status: 200,
    headers: { 'Content-Type': 'text/html; charset=utf-8' },
  });
}

export const GET: APIRoute = async ({ params, cookies }) => {
  const user = await getSessionUser(cookies);
  if (!user) return new Response('Unauthorized', { status: 401 });
  return renderPreviewHtml(params.slug || 'index');
};

export const POST: APIRoute = async ({ params, request, cookies }) => {
  const user = await getSessionUser(cookies);
  if (!user) return new Response('Unauthorized', { status: 401 });
  const body = (await request.json().catch(() => ({}))) as {
    html_content?: string;
    blocks?: BlockPatch[];
    media?: MediaPatch[];
  };
  return renderPreviewHtml(params.slug || 'index', body.html_content, body.blocks, body.media);
};
