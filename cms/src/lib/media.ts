import fs from 'node:fs';
import path from 'node:path';

export interface MediaAssetItem {
  name: string;
  url: string;
  source: 'upload' | 'theme';
  size: number;
  updatedAt: string;
}

const MIME_MAP: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.otf': 'font/otf',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mp4': 'video/mp4',
  '.json': 'application/json; charset=utf-8',
};

export function getMimeType(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  return MIME_MAP[ext] || 'application/octet-stream';
}

export function getUploadsDir(): string {
  const baseDataDir = path.dirname(path.resolve(process.cwd(), process.env.SQLITE_PATH || './data/cms.db'));
  const dir = path.join(baseDataDir, 'uploads');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export function getLocalPublicAssetsDir(): string | null {
  const candidate = path.resolve(process.cwd(), '../public/assets');
  return fs.existsSync(candidate) ? candidate : null;
}

export function listMediaAssets(): MediaAssetItem[] {
  const items: MediaAssetItem[] = [];
  const uploadsDir = getUploadsDir();

  if (fs.existsSync(uploadsDir)) {
    for (const file of fs.readdirSync(uploadsDir)) {
      const full = path.join(uploadsDir, file);
      const st = fs.statSync(full);
      if (!st.isFile()) continue;
      items.push({
        name: file,
        url: `/uploads/${file}`,
        source: 'upload',
        size: st.size,
        updatedAt: st.mtime.toISOString(),
      });
    }
  }

  const assetsDir = getLocalPublicAssetsDir();
  if (assetsDir) {
    const imgRoot = path.join(assetsDir, 'img');
    const walk = (dir: string) => {
      if (!fs.existsSync(dir)) return;
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          walk(full);
        } else if (/\.(jpe?g|png|webp|avif|svg|gif)$/i.test(entry.name)) {
          const st = fs.statSync(full);
          const rel = path.relative(path.dirname(assetsDir), full).replace(/\\/g, '/');
          items.push({
            name: rel.replace(/^assets\/img\//, ''),
            url: rel,
            source: 'theme',
            size: st.size,
            updatedAt: st.mtime.toISOString(),
          });
        }
      }
    };
    walk(path.join(imgRoot, 'hcm'));
    walk(path.join(imgRoot, 'partage-hcm'));
    walk(path.join(imgRoot, 'marque'));
  }

  return items.sort((a, b) => (a.source === b.source ? a.name.localeCompare(b.name) : a.source === 'upload' ? -1 : 1));
}
