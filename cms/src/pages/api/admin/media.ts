import fs from 'node:fs';
import path from 'node:path';
import type { APIRoute } from 'astro';
import { canEditPages, getSessionUser, logActivity, verifySameOrigin } from '../../../lib/auth';
import { getUploadsDir, listMediaAssets } from '../../../lib/media';
import { jsonErr, jsonOk } from '../../../lib/response';

const ALLOWED_EXT = new Set(['.jpg', '.jpeg', '.png', '.webp', '.avif', '.gif', '.svg', '.mp4', '.webm']);

function sanitizeSvg(rawSvg: string): string {
  return rawSvg
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/<foreignObject[\s\S]*?>[\s\S]*?<\/foreignObject>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/javascript:/gi, 'blocked:');
}

export const GET: APIRoute = async ({ cookies }) => {
  const user = await getSessionUser(cookies);
  if (!user) return jsonErr('Unauthorized', 401);
  return jsonOk({ ok: true, items: listMediaAssets() });
};

export const POST: APIRoute = async ({ request, cookies }) => {
  const user = await getSessionUser(cookies);
  if (!user) return jsonErr('Unauthorized', 401);
  if (!verifySameOrigin(request)) return jsonErr('Origin tidak valid.', 403);

  try {
    const form = await request.formData();
    const file = form.get('file');
    if (!(file instanceof File)) {
      return jsonErr('File tidak ditemukan.', 400);
    }

    const ext = path.extname(file.name).toLowerCase();
    if (!ALLOWED_EXT.has(ext)) {
      return jsonErr('Format file tidak didukung. Gunakan JPG, PNG, WebP, SVG, atau MP4/WebM.', 400);
    }
    if (file.size > 25 * 1024 * 1024) {
      return jsonErr('Ukuran file maksimal 25 MB.', 400);
    }

    const base = path
      .basename(file.name, ext)
      .toLowerCase()
      .replace(/[^a-z0-9-_]+/g, '-')
      .replace(/^-|-$/g, '') || 'image';
    const fileName = `${base}-${Date.now().toString(36)}${ext}`;
    const uploadsDir = getUploadsDir();
    const targetPath = path.join(uploadsDir, fileName);

    const arrBuf = await file.arrayBuffer();
    if (ext === '.svg') {
      const cleaned = sanitizeSvg(Buffer.from(arrBuf).toString('utf8'));
      fs.writeFileSync(targetPath, cleaned, 'utf8');
    } else {
      fs.writeFileSync(targetPath, Buffer.from(arrBuf));
    }
    await logActivity(user.email, 'upload_media', fileName, `${Math.round(file.size / 1024)} KB`);

    return jsonOk({
      ok: true,
      item: {
        name: fileName,
        url: `/uploads/${fileName}`,
        source: 'upload',
        size: file.size,
        updatedAt: new Date().toISOString(),
      },
    }, 201);
  } catch (err) {
    return jsonErr(err instanceof Error ? err.message : 'Gagal mengunggah gambar.', 500);
  }
};

export const DELETE: APIRoute = async ({ request, cookies }) => {
  const user = await getSessionUser(cookies);
  if (!user) return jsonErr('Unauthorized', 401);
  if (!verifySameOrigin(request)) return jsonErr('Origin tidak valid.', 403);
  if (!canEditPages(user)) return jsonErr('Hanya Editor/Administrator yang dapat menghapus media.', 403);

  const body = (await request.json()) as { name?: string };
  const name = (body.name || '').replace(/\.\./g, '').replace(/^\/+/, '');
  if (!name) return jsonErr('Nama file wajib diisi.', 400);

  const uploadsDir = getUploadsDir();
  const target = path.resolve(uploadsDir, name);
  if (!target.startsWith(uploadsDir) || !fs.existsSync(target)) {
    return jsonErr('File upload tidak ditemukan.', 404);
  }

  fs.unlinkSync(target);
  await logActivity(user.email, 'delete_media', name, 'Menghapus file upload');
  return jsonOk({ ok: true });
};
