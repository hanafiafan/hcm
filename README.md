# HCM (HAN Creative Marketing): website company profile

Situs statis Astro 7, bahasa Indonesia, dengan tampilan dan animasi yang sama seperti template asli (Bitwip), tetapi seluruh brand, isi, logo, warna aksen, dan gambar sudah HCM. Tagline: **#YourGrowthPartner**.

## Jalankan
```bash
npm install
npm run dev       # http://localhost:4321
npm run build     # hasil statis di dist/
npm run preview
```
Deploy ke Vercel (`vercel.json` mengatur clean URL dan header keamanan).

## Struktur
```
astro.config.mjs        output statis, build.format = "file"
src/config/site.ts      nilai brand (nama, domain, email, telepon/WA, sosial, alamat)
src/i18n/id.ts          navigasi, footer, CTA penutup, label menu
src/lib/tokens.ts       token %%brand%%, %%origin%%, %%wa%%, %%email%%, %%phone%% di konten
src/content/pages/      satu <slug>.json (SEO/meta) + <slug>.html (markup <main>) per halaman
src/content/partials/   logo footer (SVG HAN beranimasi) + JSON-LD organisasi
public/assets/          css, js, font, video (showreel), img/hcm (logo klien + foto portofolio)
_arsip-bitwip/          arsip template asli, aman dihapus
_hcm-v1/                versi pertama (tampilan lama), aman dihapus
```

Halaman: beranda, layanan (+4 detail), portofolio (+7 studi kasus), tentang, komitmen, alat, cara kerja, glosarium, berita (+3 artikel), bedah brand, kontak, terima kasih, kebijakan privasi, syarat & ketentuan, 404.

Menu utama mengikuti pola bitwip.fr/en: Layanan, Portofolio (per kategori, termasuk pet care), Tentang (Siapa kami, Komitmen, Cara kerja, Alat), Berita, lalu tombol Hubungi kami. Isi menu ada di `src/i18n/id.ts`.

## Yang perlu dilengkapi (DUMMY)
- Foto/aset: semua foto portofolio, foto tim, thumbnail video, gambar OG, serta video hero dan showreel adalah gambar dummy hasil Google Flow (produk dan wajah fiktif). Logo klien berupa SVG dummy. Aslinya diarsipkan di `_arsip-aset-lama/hcm`. Logo klien berupa `mitra-01..13.svg` dummy. Video hero/showreel masih dari template.
- Berita: 3 artikel contoh (`berita-*`), studi kasus `kasus-pet-care`, .
- Domain final: `src/config/site.ts` (`origin`, `domain`) dan ID Google Tag Manager di `public/assets/js/consentement.js` (`var GTM`).
- Testimoni (3 contoh) di beranda; tim (4 placeholder) di `/tentang`; detail 6 studi kasus; FAQ; draf kebijakan privasi dan syarat & ketentuan.
- Nama klien, izin tayang logo klien, dan foto tim asli.
- Font Cabinet Grotesk, Clash Display, dan Baila berasal dari template asli: periksa lisensinya sebelum dipakai komersial.
