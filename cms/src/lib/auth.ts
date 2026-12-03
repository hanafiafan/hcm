import crypto from 'node:crypto';
import type { AstroCookies } from 'astro';
import { dbAll, dbGet, dbRun } from './db.ts';

export const SESSION_COOKIE = 'hcm_cms_session';
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

export type UserRole = 'administrator' | 'editor' | 'author';

export interface AdminUser {
  id: string;
  email: string;
  name: string;
  role: string;
}

export function normalizeRole(role?: string): UserRole {
  if (role === 'admin' || role === 'administrator') return 'administrator';
  if (role === 'editor') return 'editor';
  return 'author';
}

export function canManageUsers(user: AdminUser): boolean {
  return normalizeRole(user.role) === 'administrator';
}

export function canManageSystem(user: AdminUser): boolean {
  return normalizeRole(user.role) === 'administrator';
}

export function canEditPages(user: AdminUser): boolean {
  const r = normalizeRole(user.role);
  return r === 'administrator' || r === 'editor';
}

export const ROLE_LABELS: Record<UserRole, string> = {
  administrator: 'Administrator',
  editor: 'Editor',
  author: 'Penulis',
};

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

export function hashApiKey(rawKey: string): string {
  return crypto.createHash('sha256').update(rawKey).digest('hex');
}

export async function createSession(userId: string): Promise<{ id: string; expiresAt: string }> {
  const id = crypto.randomBytes(32).toString('hex');
  const now = new Date();
  const expires = new Date(now.getTime() + SESSION_TTL_MS);
  // Housekeeping: purge expired sessions opportunistically
  await dbRun('DELETE FROM sessions WHERE expires_at < ?', [now.toISOString()]).catch(() => {});
  await dbRun(
    'INSERT INTO sessions (id, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)',
    [id, userId, expires.toISOString(), now.toISOString()],
  );
  return { id, expiresAt: expires.toISOString() };
}

export async function getSessionUser(cookies: AstroCookies): Promise<AdminUser | null> {
  const token = cookies.get(SESSION_COOKIE)?.value;
  if (!token) return null;

  const row = await dbGet<{
    session_id: string;
    expires_at: string;
    id: string;
    email: string;
    name: string;
    role: string;
  }>(
    `SELECT s.id AS session_id, s.expires_at, u.id, u.email, u.name, u.role
     FROM sessions s
     JOIN users u ON u.id = s.user_id
     WHERE s.id = ?`,
    [token],
  );

  if (!row) return null;
  if (new Date(row.expires_at).getTime() < Date.now()) {
    await dbRun('DELETE FROM sessions WHERE id = ?', [token]);
    return null;
  }

  return { id: row.id, email: row.email, name: row.name, role: row.role };
}

export async function deleteSession(cookies: AstroCookies): Promise<void> {
  const token = cookies.get(SESSION_COOKIE)?.value;
  if (token) {
    await dbRun('DELETE FROM sessions WHERE id = ?', [token]);
  }
  cookies.delete(SESSION_COOKIE, { path: '/' });
}

export function setSessionCookie(cookies: AstroCookies, sessionId: string, expiresAt: string, isHttps: boolean): void {
  cookies.set(SESSION_COOKIE, sessionId, {
    path: '/',
    httpOnly: true,
    sameSite: 'lax',
    secure: isHttps,
    expires: new Date(expiresAt),
  });
}

export async function verifyApiKeyHeader(request: Request): Promise<boolean> {
  const authHeader = request.headers.get('authorization');
  const xApiKey = request.headers.get('x-api-key');
  const raw = xApiKey || (authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : '');
  if (!raw) return false;

  const hashed = hashApiKey(raw);
  const found = await dbGet<{ id: string }>('SELECT id FROM api_keys WHERE key_hash = ?', [hashed]);
  if (!found) return false;

  await dbRun('UPDATE api_keys SET last_used_at = ? WHERE id = ?', [new Date().toISOString(), found.id]);
  return true;
}

export async function logActivity(actor: string, action: string, target: string, detail = ''): Promise<void> {
  await dbRun(
    'INSERT INTO activity_logs (id, actor, action, target, detail, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    [crypto.randomUUID(), actor, action, target, detail, new Date().toISOString()],
  );
}

export async function hasAnyApiKeys(): Promise<boolean> {
  const rows = await dbAll<{ id: string }>('SELECT id FROM api_keys LIMIT 1');
  return rows.length > 0;
}

const rateBuckets = new Map<string, number[]>();

export function getClientIp(request: Request): string {
  const cfIp = request.headers.get('cf-connecting-ip')?.trim();
  if (cfIp) return cfIp;
  const xff = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  if (xff) return xff;
  return request.headers.get('x-real-ip')?.trim() || 'unknown';
}

export function checkRateLimit(scope: string, key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  const bucketKey = `${scope}:${key}`;
  const prev = (rateBuckets.get(bucketKey) || []).filter((ts) => now - ts < windowMs);
  if (prev.length >= maxRequests) {
    rateBuckets.set(bucketKey, prev);
    return false;
  }
  prev.push(now);
  rateBuckets.set(bucketKey, prev);
  if (rateBuckets.size > 2000) {
    for (const [k, list] of rateBuckets.entries()) {
      if (list.every((ts) => now - ts >= windowMs)) rateBuckets.delete(k);
    }
  }
  return true;
}

export function verifySameOrigin(request: Request): boolean {
  const secFetchSite = request.headers.get('sec-fetch-site');
  if (secFetchSite === 'cross-site') return false;
  const origin = request.headers.get('origin');
  if (!origin) return true;
  try {
    const originHost = new URL(origin).host.toLowerCase();
    const expectedHosts = new Set<string>();
    const hostHdr = request.headers.get('x-forwarded-host') || request.headers.get('host');
    if (hostHdr) expectedHosts.add(hostHdr.toLowerCase());
    if (process.env.CMS_PUBLIC_URL) {
      expectedHosts.add(new URL(process.env.CMS_PUBLIC_URL).host.toLowerCase());
    }
    return expectedHosts.size === 0 || expectedHosts.has(originHost);
  } catch {
    return false;
  }
}
