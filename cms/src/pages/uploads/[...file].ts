import fs from 'node:fs';
import path from 'node:path';
import type { APIRoute } from 'astro';
import { getMimeType, getUploadsDir } from '../../lib/media';

export const GET: APIRoute = async ({ params }) => {
  const rel = (params.file || '').replace(/\.\./g, '').replace(/^\/+/, '');
  if (!rel) return new Response('Not found', { status: 404 });

  const uploadsDir = getUploadsDir();
  const fullPath = path.resolve(uploadsDir, rel);
  if (!fullPath.startsWith(uploadsDir) || !fs.existsSync(fullPath)) {
    return new Response('Not found', { status: 404 });
  }

  const buf = fs.readFileSync(fullPath);
  const headers: Record<string, string> = {
    'Content-Type': getMimeType(fullPath),
    'Cache-Control': 'public, max-age=31536000',
    'Access-Control-Allow-Origin': '*',
    'X-Content-Type-Options': 'nosniff',
  };
  if (fullPath.toLowerCase().endsWith('.svg')) {
    headers['Content-Security-Policy'] = "default-src 'none'; style-src 'unsafe-inline'";
  }
  return new Response(buf, { status: 200, headers });
};
