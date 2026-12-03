import type { APIRoute } from 'astro';
import { dbGet } from '../../../lib/db';
import { checkRateLimit, createSession, getClientIp, logActivity, setSessionCookie, verifyPassword } from '../../../lib/auth';
import { jsonErr, jsonOk } from '../../../lib/response';

export const POST: APIRoute = async ({ request, cookies, url }) => {
  try {
    const ip = getClientIp(request);
    if (!checkRateLimit('login', ip, 12, 300_000)) {
      return jsonErr('Terlalu banyak percobaan login. Silakan tunggu 5 menit.', 429);
    }
    const body = (await request.json()) as { email?: string; password?: string };
    const email = (body.email || '').trim().toLowerCase();
    const password = body.password || '';

    if (!email || !password) {
      return jsonErr('Email dan password wajib diisi.', 400);
    }

    const user = await dbGet<{
      id: string;
      email: string;
      name: string;
      password_hash: string;
      role: string;
    }>('SELECT * FROM users WHERE email = ?', [email]);

    if (!user || !verifyPassword(password, user.password_hash)) {
      return jsonErr('Email atau password salah.', 401);
    }

    const session = await createSession(user.id);
    const isHttps = url.protocol === 'https:' || request.headers.get('x-forwarded-proto') === 'https';
    setSessionCookie(cookies, session.id, session.expiresAt, isHttps);
    await logActivity(user.email, 'login', 'session', 'Berhasil masuk ke Admin Panel');

    return jsonOk({
      ok: true,
      user: { id: user.id, email: user.email, name: user.name, role: user.role },
    });
  } catch (err) {
    return jsonErr(err instanceof Error ? err.message : 'Gagal memproses login.', 500);
  }
};
