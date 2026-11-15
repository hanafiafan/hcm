import type { APIRoute } from 'astro';
import { staticFile } from '../lib/static';

export const GET: APIRoute = () =>
  new Response(staticFile('rss.xml'), { headers: { 'Content-Type': 'application/rss+xml; charset=utf-8' } });
