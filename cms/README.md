# HCM Headless CMS (`cms.hancreativemarketing.com`)

Admin Panel & Headless API terpisah berbasis **Astro SSR + SQLite/PostgreSQL** untuk mengelola seluruh halaman, teks, SEO/Meta, JSON-LD, dan konfigurasi brand situs **HAN Creative Marketing**.

## Menjalankan di Localhost

```bash
cd cms
npm install
npm run dev
```

Buka: **http://localhost:4322/**

Saat pertama kali dijalankan, database otomatis dibuat di `cms/data/cms.db` (SQLite) dan seluruh **30 halaman** serta konfigurasi brand otomatis di-seed.

### Akun Login Awal (Default)
- **Email:** `admin@hancreativemarketing.com` (atau sesuai `CMS_ADMIN_EMAIL` di `.env`)
- **Password:** `hcm-admin-2026` (atau sesuai `CMS_ADMIN_PASSWORD` di `.env`)

> Segera ubah `CMS_ADMIN_PASSWORD` melalui environment variable sebelum deploy ke production!

## Menghubungkan Web Utama (`hancreativemarketing.com`) ke CMS

Pada repo web utama, set environment variable `CMS_API_URL` saat build:

```bash
CMS_API_URL=http://localhost:4322 npm run build
# atau di production:
CMS_API_URL=https://cms.hancreativemarketing.com npm run build
```

Jika `CMS_API_URL` tidak diisi, web utama tetap berjalan normal menggunakan file statis lokal di `src/content/pages/`.

## Endpoint Headless REST API
- `GET /api/v1/health` — Status server & jumlah halaman
- `GET /api/v1/site` — Konfigurasi brand & JSON-LD organisasi
- `GET /api/v1/pages` — Daftar halaman `published`
- `GET /api/v1/pages/:slug` — Detail meta & HTML satu halaman
- `GET /api/v1/export` — Seluruh bundle (`site`, `organization`, `pages`) untuk build web utama

## Deploy Terpisah ke `cms.hancreativemarketing.com` (Coolify / Docker)
1. Arahkan Coolify ke folder `cms/` (atau repo terpisah hasil copy folder `cms/`).
2. Set `DATABASE_URL` ke PostgreSQL **atau** mount volume persistent ke `/app/data` untuk SQLite.
3. Set `CMS_ADMIN_EMAIL`, `CMS_ADMIN_PASSWORD`, dan `CMS_PUBLIC_URL=https://cms.hancreativemarketing.com`.
4. (Opsional) Isi `BUILD_WEBHOOK_URL` di menu **Integrasi & API** agar tombol **Publish / Trigger Rebuild** memicu rebuild otomatis web utama.
