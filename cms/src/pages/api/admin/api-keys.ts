import crypto from 'node:crypto';
import type { APIRoute } from 'astro';
import { dbRun } from '../../../lib/db';
import { canManageSystem, getSessionUser, hashApiKey, logActivity, verifySameOrigin } from '../../../lib/auth';
import { jsonErr, jsonOk } from '../../../lib/response';

export const POST: APIRoute = async ({ request, cookies }) => {
  const user = await getSessionUser(cookies);
  if (!user) return jsonErr('Unauthorized', 401);
  if (!verifySameOrigin(request)) return jsonErr('Origin tidak valid.', 403);
  if (!canManageSystem(user)) return jsonErr('Hanya Administrator yang dapat membuat API Key.', 403);

  const body = (await request.json()) as { name?: string };
  const name = (body.name || 'Web Utama Build Key').trim();
  const rawKey = `hcm_live_${crypto.randomBytes(24).toString('hex')}`;
  const keyHash = hashApiKey(rawKey);
  const keyPrefix = rawKey.slice(0, 16) + '...';
  const id = crypto.randomUUID();
  const now = new Date().toISOString();

  await dbRun(
    'INSERT INTO api_keys (id, name, key_prefix, key_hash, created_at) VALUES (?, ?, ?, ?, ?)',
    [id, name, keyPrefix, keyHash, now],
  );
  await logActivity(user.email, 'create_api_key', name, `Prefix: ${keyPrefix}`);

  return jsonOk({ ok: true, id, name, keyPrefix, rawKey, createdAt: now }, 201);
};

export const DELETE: APIRoute = async ({ request, cookies }) => {
  const user = await getSessionUser(cookies);
  if (!user) return jsonErr('Unauthorized', 401);
  if (!verifySameOrigin(request)) return jsonErr('Origin tidak valid.', 403);
  if (!canManageSystem(user)) return jsonErr('Hanya Administrator yang dapat menghapus API Key.', 403);

  const body = (await request.json()) as { id?: string };
  if (!body.id) return jsonErr('id wajib diisi', 400);

  await dbRun('DELETE FROM api_keys WHERE id = ?', [body.id]);
  await logActivity(user.email, 'delete_api_key', body.id, 'Menghapus API Key');
  return jsonOk({ ok: true });
};
