import type { APIRoute } from 'astro';
import { dbGet, getDialect } from '../../../lib/db';
import { corsPreflight, jsonOk } from '../../../lib/response';

export const OPTIONS: APIRoute = () => corsPreflight();

export const GET: APIRoute = async () => {
  const countRow = await dbGet<{ total: number }>('SELECT COUNT(*) AS total FROM pages');
  return jsonOk(
    {
      ok: true,
      service: 'hcm-cms',
      dialect: getDialect(),
      pagesCount: Number(countRow?.total ?? 0),
      timestamp: new Date().toISOString(),
    },
    200,
    true,
  );
};
