import { SITE } from '../config/site';

const TOKENS: Record<string, string> = {
  origin: SITE.origin,
  brand: SITE.name,
  brandUpper: SITE.name.toUpperCase(),
  domain: SITE.domain,
  email: SITE.email,
  phone: SITE.phone,
  wa: SITE.wa,
  fullName: SITE.fullName,
  phoneIntl: SITE.phoneIntl,
  phoneHref: SITE.phoneHref,
  v: SITE.assetVersion,
};

/** Replace %%token%% placeholders found in page content with SITE values. */
export const fill = (s: string): string => s.replace(/%%(\w+)%%/g, (m, k) => TOKENS[k] ?? m);
