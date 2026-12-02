import { dbGet } from './db';
import { DEFAULT_SITE, type SiteConfig } from './seed';

export async function getSiteConfig(): Promise<SiteConfig> {
  const row = await dbGet<{ value_json: string }>('SELECT value_json FROM site_settings WHERE key = ?', ['site']);
  if (!row) return DEFAULT_SITE;
  try {
    return { ...DEFAULT_SITE, ...(JSON.parse(row.value_json) as Partial<SiteConfig>) };
  } catch {
    return DEFAULT_SITE;
  }
}

export function buildTokens(site: SiteConfig): Record<string, string> {
  return {
    origin: site.origin,
    brand: site.name,
    brandUpper: site.name.toUpperCase(),
    domain: site.domain,
    email: site.email,
    phone: site.phone,
    wa: site.wa,
    fullName: site.fullName,
    phoneIntl: site.phoneIntl,
    phoneHref: site.phoneHref,
    v: site.assetVersion,
  };
}

export function fillTokens(input: string, site: SiteConfig): string {
  const tokens = buildTokens(site);
  return input.replace(/%%(\w+)%%/g, (m, k) => tokens[k] ?? m);
}
