import type { APIRoute } from 'astro';
import { deleteSession, getSessionUser, logActivity } from '../../../lib/auth';
import { jsonOk } from '../../../lib/response';

export const POST: APIRoute = async ({ cookies }) => {
  const user = await getSessionUser(cookies);
  if (user) {
    await logActivity(user.email, 'logout', 'session', 'Keluar dari Admin Panel');
  }
  await deleteSession(cookies);
  return jsonOk({ ok: true });
};
