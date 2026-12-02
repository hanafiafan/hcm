import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { dbAll, dbGet, dbRun } from './db.ts';
import { hashPassword } from './auth.ts';
import { DEFAULT_NAVIGATION } from './navigation.ts';
import { DEFAULT_PLUGINS } from './plugins.ts';

export interface SiteConfig {
  name: string;
  fullName: string;
  origin: string;
  domain: string;
  email: string;
  phone: string;
  phoneIntl: string;
  phoneHref: string;
  wa: string;
  foundedYear: number;
  copyrightYear: number;
  themeColor: string;
  assetVersion: string;
  gtmId?: string;
  social: {
    instagram: string;
    tiktok: string;
  };
}

export const DEFAULT_SITE: SiteConfig = {
  name: 'HCM',
  fullName: 'HAN Creative Marketing',
  origin: 'https://hancreativemarketing.com',
  domain: 'hancreativemarketing.com',
  email: 'hancreativemarketing@gmail.com',
  phone: '+62 857-3205-2021',
  phoneIntl: '+62 857-3205-2021',
  phoneHref: '+6285732052021',
  wa: '6285732052021',
  foundedYear: 2016,
  copyrightYear: 2026,
  themeColor: '#1730FC',
  assetVersion: 'hcm77',
  gtmId: '',
  social: {
    instagram: 'https://www.instagram.com/hancreative.marketing/',
    tiktok: 'https://www.tiktok.com/@hancreative.marketing',
  },
};

export function inferCategory(slug: string): string {
  if (slug === 'index' || slug === '') return 'utama';
  if (slug.startsWith('layanan')) return 'layanan';
  if (slug.startsWith('kasus-') || slug === 'portofolio') return 'portofolio';
  if (slug.startsWith('berita')) return 'berita';
  if (['tentang', 'komitmen', 'cara-kerja', 'alat', 'glosarium', 'bedah-brand', 'kontak'].includes(slug)) {
    return 'perusahaan';
  }
  return 'legal-utilitas';
}

function resolveSeedSourceDir(): string | null {
  const candidates = [
    process.env.SEED_SOURCE_DIR,
    path.resolve(process.cwd(), '../src'),
    path.resolve(process.cwd(), 'seed-data'),
  ].filter(Boolean) as string[];

  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, 'content', 'pages'))) {
      return dir;
    }
  }
  return null;
}

function parseSiteTs(siteTsPath: string): SiteConfig {
  if (!fs.existsSync(siteTsPath)) return DEFAULT_SITE;
  const raw = fs.readFileSync(siteTsPath, 'utf8');
  const pick = (key: string, fallback: string) => {
    const m = raw.match(new RegExp(`${key}:\\s*'([^']*)'`));
    return m ? m[1] : fallback;
  };
  const pickNum = (key: string, fallback: number) => {
    const m = raw.match(new RegExp(`${key}:\\s*(\\d+)`));
    return m ? Number(m[1]) : fallback;
  };
  return {
    name: pick('name', DEFAULT_SITE.name),
    fullName: pick('fullName', DEFAULT_SITE.fullName),
    origin: pick('origin', DEFAULT_SITE.origin),
    domain: pick('domain', DEFAULT_SITE.domain),
    email: pick('email', DEFAULT_SITE.email),
    phone: pick('phone', DEFAULT_SITE.phone),
    phoneIntl: pick('phoneIntl', DEFAULT_SITE.phoneIntl),
    phoneHref: pick('phoneHref', DEFAULT_SITE.phoneHref),
    wa: pick('wa', DEFAULT_SITE.wa),
    foundedYear: pickNum('foundedYear', DEFAULT_SITE.foundedYear),
    copyrightYear: pickNum('copyrightYear', DEFAULT_SITE.copyrightYear),
    themeColor: pick('themeColor', DEFAULT_SITE.themeColor),
    assetVersion: pick('assetVersion', DEFAULT_SITE.assetVersion),
    social: {
      instagram: pick('instagram', DEFAULT_SITE.social.instagram),
      tiktok: pick('tiktok', DEFAULT_SITE.social.tiktok),
    },
  };
}

export async function seedIfEmpty(forcePages = false): Promise<{ usersSeeded: number; pagesSeeded: number }> {
  const now = new Date().toISOString();
  let usersSeeded = 0;
  let pagesSeeded = 0;

  // 1. Seed default admin user if users table is empty
  const existingUser = await dbGet<{ id: string }>('SELECT id FROM users LIMIT 1');
  if (!existingUser) {
    const email = process.env.CMS_ADMIN_EMAIL || 'admin@hancreativemarketing.com';
    const name = process.env.CMS_ADMIN_NAME || 'Admin HCM';
    const password = process.env.CMS_ADMIN_PASSWORD || 'hcm-admin-2026';
    await dbRun(
      'INSERT INTO users (id, email, name, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      [crypto.randomUUID(), email.toLowerCase(), name, hashPassword(password), 'administrator', now],
    );
    usersSeeded = 1;
  }

  const srcDir = resolveSeedSourceDir();

  // 2. Seed site_settings if missing
  const existingSite = await dbGet<{ key: string }>('SELECT key FROM site_settings WHERE key = ?', ['site']);
  if (!existingSite) {
    const siteCfg = srcDir ? parseSiteTs(path.join(srcDir, 'config', 'site.ts')) : DEFAULT_SITE;
    await dbRun(
      'INSERT INTO site_settings (key, value_json, updated_at) VALUES (?, ?, ?)',
      ['site', JSON.stringify(siteCfg, null, 2), now],
    );
  }

  const existingOrg = await dbGet<{ key: string }>('SELECT key FROM site_settings WHERE key = ?', ['organization']);
  if (!existingOrg) {
    const orgPath = srcDir ? path.join(srcDir, 'content', 'partials', 'organization.json') : '';
    const orgRaw = orgPath && fs.existsSync(orgPath)
      ? fs.readFileSync(orgPath, 'utf8')
      : JSON.stringify({ '@context': 'https://schema.org', '@type': 'ProfessionalService', name: '%%fullName%%' }, null, 2);
    await dbRun(
      'INSERT INTO site_settings (key, value_json, updated_at) VALUES (?, ?, ?)',
      ['organization', orgRaw, now],
    );
  }

  const existingWebhook = await dbGet<{ key: string }>('SELECT key FROM site_settings WHERE key = ?', ['webhook']);
  if (!existingWebhook) {
    await dbRun(
      'INSERT INTO site_settings (key, value_json, updated_at) VALUES (?, ?, ?)',
      [
        'webhook',
        JSON.stringify({
          buildWebhookUrl: process.env.BUILD_WEBHOOK_URL || '',
          buildWebhookSecret: process.env.BUILD_WEBHOOK_SECRET || '',
          lastTriggeredAt: '',
          lastStatus: '',
        }),
        now,
      ],
    );
  }

  const existingNav = await dbGet<{ key: string }>('SELECT key FROM site_settings WHERE key = ?', ['navigation']);
  if (!existingNav) {
    await dbRun(
      'INSERT INTO site_settings (key, value_json, updated_at) VALUES (?, ?, ?)',
      ['navigation', JSON.stringify(DEFAULT_NAVIGATION, null, 2), now],
    );
  }

  const existingPlugins = await dbGet<{ key: string }>('SELECT key FROM site_settings WHERE key = ?', ['plugins']);
  if (!existingPlugins) {
    await dbRun(
      'INSERT INTO site_settings (key, value_json, updated_at) VALUES (?, ?, ?)',
      ['plugins', JSON.stringify(DEFAULT_PLUGINS, null, 2), now],
    );
  }

  // 3. Seed pages from ../src/content/pages
  const existingPages = await dbAll<{ slug: string }>('SELECT slug FROM pages LIMIT 1');
  if ((existingPages.length === 0 || forcePages) && srcDir) {
    const pagesDir = path.join(srcDir, 'content', 'pages');
    const jsonFiles = fs.readdirSync(pagesDir).filter((f) => f.endsWith('.json')).sort();
    for (const file of jsonFiles) {
      const slug = file.replace(/\.json$/, '');
      const htmlPath = path.join(pagesDir, `${slug}.html`);
      if (!fs.existsSync(htmlPath)) continue;

      const metaRaw = fs.readFileSync(path.join(pagesDir, file), 'utf8');
      const htmlRaw = fs.readFileSync(htmlPath, 'utf8');
      const meta = JSON.parse(metaRaw) as { title?: string; description?: string; lang?: string };
      const title = meta.title || slug;
      const description = meta.description || '';
      const lang = meta.lang || 'id';
      const category = inferCategory(slug);

      const exists = await dbGet<{ slug: string }>('SELECT slug FROM pages WHERE slug = ?', [slug]);
      if (exists && !forcePages) continue;

      if (exists) {
        await dbRun(
          'UPDATE pages SET title = ?, description = ?, lang = ?, category = ?, meta_json = ?, html_content = ?, updated_at = ?, updated_by = ? WHERE slug = ?',
          [title, description, lang, category, metaRaw, htmlRaw, now, 'seed', slug],
        );
      } else {
        await dbRun(
          'INSERT INTO pages (slug, title, description, lang, category, status, meta_json, html_content, updated_at, updated_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
          [slug, title, description, lang, category, 'published', metaRaw, htmlRaw, now, 'seed'],
        );
      }
      pagesSeeded++;
    }
  }

  return { usersSeeded, pagesSeeded };
}
