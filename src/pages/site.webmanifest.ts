import type { APIRoute } from 'astro';
import { staticFile } from '../lib/static';

export const GET: APIRoute = () =>
  new Response(staticFile('site.webmanifest'), { headers: { 'Content-Type': 'application/manifest+json; charset=utf-8' } });
