import type { APIRoute } from 'astro';
import { dbAll, withTransaction } from '../../../lib/db';
import { canManageSystem, getSessionUser, logActivity, verifySameOrigin } from '../../../lib/auth';
import { jsonErr, jsonOk } from '../../../lib/response';

export const GET: APIRoute = async ({ cookies }) => {
  const user = await getSessionUser(cookies);
  if (!user) return jsonErr('Unauthorized', 401);
  if (!canManageSystem(user)) return jsonErr('Hanya Administrator yang dapat mengunduh backup.', 403);

  const settings = await dbAll<{ key: string; value_json: string; updated_at: string }>('SELECT key, value_json, updated_at FROM site_settings');
  const pages = await dbAll<Record<string, unknown>>('SELECT * FROM pages ORDER BY slug ASC');
  const leads = await dbAll<Record<string, unknown>>('SELECT * FROM leads ORDER BY created_at DESC');

  const bundle = {
    exportedAt: new Date().toISOString(),
    version: 1,
    settings,
    pages,
    leads,
  };

  return new Response(JSON.stringify(bundle, null, 2), {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="hcm-cms-backup-${new Date().toISOString().slice(0, 10)}.json"`,
    },
  });
};

export const POST: APIRoute = async ({ request, cookies }) => {
  const user = await getSessionUser(cookies);
  if (!user) return jsonErr('Unauthorized', 401);
  if (!verifySameOrigin(request)) return jsonErr('Origin tidak valid.', 403);
  if (!canManageSystem(user)) return jsonErr('Hanya Administrator yang dapat memulihkan backup.', 403);

  try {
    const bundle = (await request.json()) as {
      settings?: Array<{ key: string; value_json: string; updated_at?: string }>;
      pages?: Array<{
        slug: string;
        title: string;
        description: string;
        lang: string;
        category: string;
        status: string;
        meta_json: string;
        html_content: string;
        updated_at?: string;
        updated_by?: string;
      }>;
    };

    if (!Array.isArray(bundle.pages) || !Array.isArray(bundle.settings)) {
      return jsonErr('Format file backup JSON tidak valid.', 400);
    }

    const now = new Date().toISOString();
    await withTransaction(async (txRun) => {
      for (const s of bundle.settings!) {
        if (!s.key || typeof s.value_json !== 'string') continue;
        await txRun(
          'INSERT INTO site_settings (key, value_json, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at',
          [s.key, s.value_json, s.updated_at || now],
        );
      }

      for (const p of bundle.pages!) {
        if (!p.slug || !p.html_content || !p.meta_json) continue;
        await txRun(
          'INSERT INTO pages (slug, title, description, lang, category, status, meta_json, html_content, updated_at, updated_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(slug) DO UPDATE SET title = excluded.title, description = excluded.description, lang = excluded.lang, category = excluded.category, status = excluded.status, meta_json = excluded.meta_json, html_content = excluded.html_content, updated_at = excluded.updated_at, updated_by = excluded.updated_by',
          [
            p.slug,
            p.title || p.slug,
            p.description || '',
            p.lang || 'id',
            p.category || 'umum',
            p.status || 'published',
            p.meta_json,
            p.html_content,
            p.updated_at || now,
            user.email,
          ],
        );
      }
    });

    await logActivity(user.email, 'restore_backup', 'database', `Memulihkan ${bundle.pages.length} halaman dari backup JSON`);
    return jsonOk({ ok: true, restoredPages: bundle.pages.length });
  } catch (err) {
    return jsonErr(err instanceof Error ? err.message : 'Gagal memulihkan backup.', 400);
  }
};
