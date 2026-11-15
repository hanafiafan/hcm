export type Lang = 'id';

export interface Shape { shape: string; color: string }

export interface NavLink { href: string; label: string; sub?: string; shape?: Shape }

export interface Dict {
  /** Prefix for asset and relative internal URLs ('' on normal pages, '/' on the 404). */
  base: string;
  home: string;
  skip: string;
  logoLabel: (brand: string) => string;
  burger: string;
  navLabel: string;
  menuAria: string;
  cta: { href: string; label: string };
  /** Closing call-to-action section shown above the footer. */
  closing: { title: [string, string, string, string]; lead: string };
  services: NavBlock;
  work: NavBlock & { sectorsLabel: string };
  about: NavBlock;
  news: { href: string; label: string };
  menuPhoneLabel: string;
  clocksLabel: string;
  clocks: { code: string; label: string; href: string; tz: string }[];
  anchors: { navLabel: string; links: { href: string; label: string }[]; cta: { href: string; label: string } };
  footer: FooterDict;
}

export interface NavBlock {
  href: string;
  label: string;
  submenuLabel: string;
  /** Sub-panel headline: plain text + highlighted last word(s). */
  lead: [string, string];
  all: string;
  items: NavLink[];
}

export interface FooterDict {
  group: {
    label: string;
    parentAlt: string;
    listLabel: string;
    items: { href?: string; verb?: string; external?: boolean; logo: { src: string; alt: string; width: number; height: number }; act: string; text: string; link?: string }[];
  };
  colsLabel: string;
  columns: { label: string; links: NavLink[] }[];
  studioLabel: string;
  contactLabel: string;
  newTab: string;
  cursor: string;
  legal: { href: string; label: string }[];
  cookies: string;
}
