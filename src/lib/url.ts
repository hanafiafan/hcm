/**
 * French pages use relative internal URLs ('' base) and English pages use
 * root-relative ones ('/' base). The 404 page is served at any depth, so it
 * uses '/' as well. `makeUrl` applies the right prefix to a dictionary href.
 */
export const makeUrl = (base: string) => (href: string): string => {
  if (!base) return href;
  if (href === './') return '/';
  return /^(\/|#|tel:|mailto:|https?:)/.test(href) ? href : `${base}${href}`;
};
