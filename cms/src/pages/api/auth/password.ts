import type { APIRoute } from 'astro';
import { dbGet, dbRun } from '../../../lib/db';
import { getSessionUser, hashPassword, logActivity, verifyPassword, verifySameOrigin } from '../../../lib/auth';
import { jsonErr, jsonOk } from '../../../lib/response';

export const POST: APIRoute = async ({ request, cookies }) => {
  const user = await getSessionUser(cookies);
  if (!user) return jsonErr('Unauthorized', 401);
  if (!verifySameOrigin(request)) return jsonErr('Origin tidak valid.', 403);

  try {
    const body = (await request.json()) as {
      name?: string;
      currentPassword?: string;
      newPassword?: string;
    };

    const nextName = (body.name || user.name).trim();
    if (!nextName) return jsonErr('Nama tampilan tidak boleh kosong.', 400);

    const newPass = (body.newPassword || '').trim();
    if (newPass) {
      if (newPass.length < 6) {
        return jsonErr('Password baru minimal 6 karakter.', 400);
      }
      const row = await dbGet<{ password_hash: string }>('SELECT password_hash FROM users WHERE id = ?', [user.id]);
      if (!row || !verifyPassword(body.currentPassword || '', row.password_hash)) {
        return jsonErr('Password saat ini tidak sesuai.', 400);
      }
      await dbRun('UPDATE users SET name = ?, password_hash = ? WHERE id = ?', [nextName, hashPassword(newPass), user.id]);
      await logActivity(user.email, 'update_user', user.email, 'Memperbarui profil & password pribadi');
    } else {
      await dbRun('UPDATE users SET name = ? WHERE id = ?', [nextName, user.id]);
      await logActivity(user.email, 'update_user', user.email, `Memperbarui nama tampilan menjadi ${nextName}`);
    }

    return jsonOk({ ok: true, name: nextName });
  } catch (err) {
    return jsonErr(err instanceof Error ? err.message : 'Gagal memperbarui profil.', 500);
  }
};
