import crypto from 'node:crypto';
import type { APIRoute } from 'astro';
import { dbAll, dbGet, dbRun } from '../../../lib/db';
import {
  canManageUsers,
  getSessionUser,
  hashPassword,
  logActivity,
  normalizeRole,
  verifySameOrigin,
  type UserRole,
} from '../../../lib/auth';
import { jsonErr, jsonOk } from '../../../lib/response';

const VALID_ROLES = new Set<UserRole>(['administrator', 'editor', 'author']);

export const GET: APIRoute = async ({ cookies }) => {
  const user = await getSessionUser(cookies);
  if (!user) return jsonErr('Unauthorized', 401);
  if (!canManageUsers(user)) return jsonErr('Hanya Administrator yang dapat mengelola pengguna.', 403);

  const users = await dbAll<{ id: string; email: string; name: string; role: string; created_at: string }>(
    'SELECT id, email, name, role, created_at FROM users ORDER BY created_at ASC',
  );
  return jsonOk({
    ok: true,
    users: users.map((u) => ({ ...u, role: normalizeRole(u.role) })),
  });
};

export const POST: APIRoute = async ({ request, cookies }) => {
  const user = await getSessionUser(cookies);
  if (!user) return jsonErr('Unauthorized', 401);
  if (!verifySameOrigin(request)) return jsonErr('Origin tidak valid.', 403);
  if (!canManageUsers(user)) return jsonErr('Hanya Administrator yang dapat membuat akun baru.', 403);

  try {
    const body = (await request.json()) as {
      name?: string;
      email?: string;
      password?: string;
      role?: string;
    };
    const name = (body.name || '').trim();
    const email = (body.email || '').trim().toLowerCase();
    const password = body.password || '';
    const role = (body.role || 'editor').trim() as UserRole;

    if (!name || !email || !email.includes('@')) {
      return jsonErr('Nama dan email valid wajib diisi.', 400);
    }
    if (password.length < 6) {
      return jsonErr('Password minimal 6 karakter.', 400);
    }
    if (!VALID_ROLES.has(role)) {
      return jsonErr('Role tidak valid.', 400);
    }

    const exists = await dbGet<{ id: string }>('SELECT id FROM users WHERE email = ?', [email]);
    if (exists) {
      return jsonErr('Email sudah terdaftar.', 409);
    }

    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    await dbRun(
      'INSERT INTO users (id, email, name, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      [id, email, name, hashPassword(password), role, now],
    );
    await logActivity(user.email, 'create_user', email, `Role: ${role}`);

    return jsonOk({ ok: true, id, email, name, role, createdAt: now }, 201);
  } catch (err) {
    return jsonErr(err instanceof Error ? err.message : 'Gagal membuat akun pengguna.', 500);
  }
};

export const PUT: APIRoute = async ({ request, cookies }) => {
  const user = await getSessionUser(cookies);
  if (!user) return jsonErr('Unauthorized', 401);
  if (!verifySameOrigin(request)) return jsonErr('Origin tidak valid.', 403);
  if (!canManageUsers(user)) return jsonErr('Hanya Administrator yang dapat mengubah akun.', 403);

  try {
    const body = (await request.json()) as {
      id?: string;
      name?: string;
      role?: string;
      password?: string;
    };
    if (!body.id) return jsonErr('ID pengguna wajib diisi.', 400);

    const target = await dbGet<{ id: string; email: string; role: string }>('SELECT id, email, role FROM users WHERE id = ?', [body.id]);
    if (!target) return jsonErr('Pengguna tidak ditemukan.', 404);

    const nextName = (body.name || '').trim();
    const nextRole = (body.role || normalizeRole(target.role)) as UserRole;
    if (!nextName) return jsonErr('Nama tidak boleh kosong.', 400);
    if (!VALID_ROLES.has(nextRole)) return jsonErr('Role tidak valid.', 400);

    // Prevent removing the last administrator
    if (normalizeRole(target.role) === 'administrator' && nextRole !== 'administrator') {
      const admins = await dbAll<{ id: string; role: string }>('SELECT id, role FROM users');
      const adminCount = admins.filter((u) => normalizeRole(u.role) === 'administrator').length;
      if (adminCount <= 1) {
        return jsonErr('Tidak bisa menurunkan role Administrator terakhir.', 400);
      }
    }

    await dbRun('UPDATE users SET name = ?, role = ? WHERE id = ?', [nextName, nextRole, body.id]);
    if (body.password && body.password.trim()) {
      if (body.password.trim().length < 6) {
        return jsonErr('Password baru minimal 6 karakter.', 400);
      }
      await dbRun('UPDATE users SET password_hash = ? WHERE id = ?', [hashPassword(body.password.trim()), body.id]);
    }

    await logActivity(user.email, 'update_user', target.email, `Nama: ${nextName} | Role: ${nextRole}`);
    return jsonOk({ ok: true });
  } catch (err) {
    return jsonErr(err instanceof Error ? err.message : 'Gagal memperbarui akun.', 500);
  }
};

export const DELETE: APIRoute = async ({ request, cookies }) => {
  const user = await getSessionUser(cookies);
  if (!user) return jsonErr('Unauthorized', 401);
  if (!verifySameOrigin(request)) return jsonErr('Origin tidak valid.', 403);
  if (!canManageUsers(user)) return jsonErr('Hanya Administrator yang dapat menghapus akun.', 403);

  const body = (await request.json()) as { id?: string };
  if (!body.id) return jsonErr('ID pengguna wajib diisi.', 400);
  if (body.id === user.id) return jsonErr('Anda tidak bisa menghapus akun Anda sendiri yang sedang login.', 400);

  const target = await dbGet<{ id: string; email: string; role: string }>('SELECT id, email, role FROM users WHERE id = ?', [body.id]);
  if (!target) return jsonErr('Pengguna tidak ditemukan.', 404);

  if (normalizeRole(target.role) === 'administrator') {
    const admins = await dbAll<{ id: string; role: string }>('SELECT id, role FROM users');
    const adminCount = admins.filter((u) => normalizeRole(u.role) === 'administrator').length;
    if (adminCount <= 1) {
      return jsonErr('Tidak bisa menghapus Administrator terakhir.', 400);
    }
  }

  await dbRun('DELETE FROM users WHERE id = ?', [body.id]);
  await logActivity(user.email, 'delete_user', target.email, 'Menghapus akun pengguna');
  return jsonOk({ ok: true });
};
