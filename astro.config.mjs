import { defineConfig } from 'astro/config';
import { SITE } from './src/config/site';

export default defineConfig({
  site: SITE.origin,
  output: 'static',
  trailingSlash: 'never',
  redirects: { '/layanan-web-konten': '/layanan-website' },
  build: { format: 'file' },
  compressHTML: false,
  devToolbar: { enabled: false },
});
