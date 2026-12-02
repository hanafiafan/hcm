import fs from 'node:fs';
import path from 'node:path';
import type { APIRoute } from 'astro';
import { getLocalPublicAssetsDir, getMimeType } from '../../lib/media';
import { getSiteConfig } from '../../lib/tokens';

export const GET: APIRoute = async ({ params }) => {
  const rel = (params.file || '').replace(/\.\./g, '').replace(/^\/+/, '');
  if (!rel) return new Response('Not found', { status: 404 });

  const assetsDir = getLocalPublicAssetsDir();
  if (assetsDir) {
    const fullPath = path.resolve(assetsDir, rel);
    if (fullPath.startsWith(assetsDir) && fs.existsSync(fullPath) && fs.statSync(fullPath).isFile()) {
      const buf = fs.readFileSync(fullPath);
      return new Response(buf, {
        status: 200,
        headers: {
          'Content-Type': getMimeType(fullPath),
          'Cache-Control': 'public, max-age=3600',
        },
      });
    }
  }

  const site = await getSiteConfig();
  return Response.redirect(`${site.origin}/assets/${rel}`, 302);
};
