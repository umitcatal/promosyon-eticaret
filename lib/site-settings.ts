import { db } from "./db";
import {
  DEFAULT_PRODUCT_AFFIX_SETTINGS,
  normalizeProductAffixSettings,
  PRODUCT_AFFIX_SETTING_KEY,
  type ProductAffixSettings,
} from "./product-affix";
import {
  DEFAULT_PRODUCT_LIST_SETTINGS,
  normalizeProductListSettings,
  PRODUCT_LIST_SETTINGS_KEY,
  type ProductListSettings,
} from "./product-list-settings";
import {
  DEFAULT_SLIDER_SETTINGS,
  normalizeSliderSettings,
  SLIDER_SETTINGS_KEY,
} from "./slider-effects";
import type { SliderSettings } from "./types";

export type SiteRow = {
  id: number;
  name: string;
  slug: string;
  active: number;
  created_at: string;
};

export type SiteFavicon = {
  icon32: string;
  apple: string;
  icon192: string;
  icon512: string;
};

export type SiteIdentity = {
  siteId: number;
  siteName: string;
  seoTitle: string;
  seoDescription: string;
  ogImageUrl: string;
  logoUrl: string | null;
};

export const SITE_NAME_KEY = "site_name";
export const SEO_TITLE_KEY = "seo_title";
export const SEO_DESCRIPTION_KEY = "seo_description";
export const OG_IMAGE_KEY = "og_image_url";
export const LOGO_URL_KEY = "logo_url";
export const LOGO_WIDTH_HEADER_KEY = "logo_width_header";
export const LOGO_WIDTH_FOOTER_KEY = "logo_width_footer";
export const MAIL_SIGNATURE_BANNER_KEY = "mail_signature_banner_url";
export const FAVICON_KEY = "favicon";

export const LOGO_WIDTH_MIN = 40;
export const LOGO_WIDTH_MAX = 600;

export type SiteLogoWidths = {
  header: number | null;
  footer: number | null;
};

const DEFAULT_SITE_NAME = "Kurumsal Promo";
const DEFAULT_SEO_DESCRIPTION =
  "Kurumsal promosyon ürünleri: kalem, çanta, teknoloji, termos ve daha fazlası. Şirket logonuzla özelleştirilebilen yüzlerce ürün.";
const DEFAULT_OG_IMAGE = "/logo-meta.jpg";

export const DEFAULT_FAVICON: SiteFavicon = {
  icon32: "/favicon/favicon-32x32.png",
  apple: "/favicon/apple-touch-icon.png",
  icon192: "/favicon/android-chrome-192x192.png",
  icon512: "/favicon/android-chrome-512x512.png",
};

const FAVICON_KEYS = ["icon32", "apple", "icon192", "icon512"] as const;

function parseFavicon(raw: string | null): SiteFavicon | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<SiteFavicon> | null;
    if (!parsed) return null;
    const valid = FAVICON_KEYS.every((key) => {
      const value = parsed[key];
      return (
        typeof value === "string" &&
        value.startsWith("/uploads/favicon/") &&
        !value.includes("..")
      );
    });
    return valid ? (parsed as SiteFavicon) : null;
  } catch {
    return null;
  }
}

export function listSites(): SiteRow[] {
  return db
    .prepare(
      "SELECT id, name, slug, active, created_at FROM sites ORDER BY id"
    )
    .all() as SiteRow[];
}

export function getSiteRow(siteId: number): SiteRow | null {
  const row = db
    .prepare(
      "SELECT id, name, slug, active, created_at FROM sites WHERE id = ?"
    )
    .get(siteId) as SiteRow | undefined;
  return row ?? null;
}

export function getSiteSetting(siteId: number, key: string): string | null {
  const row = db
    .prepare("SELECT value FROM site_settings WHERE site_id = ? AND key = ?")
    .get(siteId, key) as { value: string } | undefined;
  return row?.value ?? null;
}

export function setSiteSetting(siteId: number, key: string, value: string) {
  db.prepare(
    `INSERT INTO site_settings (site_id, key, value) VALUES (?, ?, ?)
     ON CONFLICT(site_id, key) DO UPDATE SET value = excluded.value`
  ).run(siteId, key, value);
}

export function getProductAffixSettings(siteId: number): ProductAffixSettings {
  const raw = getSiteSetting(siteId, PRODUCT_AFFIX_SETTING_KEY);
  if (!raw) return DEFAULT_PRODUCT_AFFIX_SETTINGS;

  try {
    return (
      normalizeProductAffixSettings(JSON.parse(raw)) ??
      DEFAULT_PRODUCT_AFFIX_SETTINGS
    );
  } catch {
    return DEFAULT_PRODUCT_AFFIX_SETTINGS;
  }
}

export function readProductListSettings(siteId: number): ProductListSettings {
  const raw = getSiteSetting(siteId, PRODUCT_LIST_SETTINGS_KEY);
  if (!raw) return { ...DEFAULT_PRODUCT_LIST_SETTINGS };

  try {
    return normalizeProductListSettings(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_PRODUCT_LIST_SETTINGS };
  }
}

export function readSliderSettings(siteId: number): SliderSettings {
  const raw = getSiteSetting(siteId, SLIDER_SETTINGS_KEY);
  if (!raw) return { ...DEFAULT_SLIDER_SETTINGS };

  try {
    return normalizeSliderSettings(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_SLIDER_SETTINGS };
  }
}

export function getSiteFavicon(siteId: number): SiteFavicon | null {
  return parseFavicon(getSiteSetting(siteId, FAVICON_KEY));
}

export function parseLogoWidth(raw: string | null): number | null {
  if (!raw) return null;
  const value = Number(raw.trim());
  if (
    !Number.isInteger(value) ||
    value < LOGO_WIDTH_MIN ||
    value > LOGO_WIDTH_MAX
  ) {
    return null;
  }
  return value;
}

export function getSiteLogoWidths(siteId: number): SiteLogoWidths {
  return {
    header: parseLogoWidth(getSiteSetting(siteId, LOGO_WIDTH_HEADER_KEY)),
    footer: parseLogoWidth(getSiteSetting(siteId, LOGO_WIDTH_FOOTER_KEY)),
  };
}

export function getMailSignatureBannerUrl(siteId: number): string | null {
  return trimmedSetting(siteId, MAIL_SIGNATURE_BANNER_KEY) || null;
}

export function getSiteSettings(siteId: number): Record<string, string> {
  const rows = db
    .prepare("SELECT key, value FROM site_settings WHERE site_id = ?")
    .all(siteId) as { key: string; value: string }[];
  return Object.fromEntries(rows.map((row) => [row.key, row.value]));
}

function trimmedSetting(siteId: number, key: string): string {
  return getSiteSetting(siteId, key)?.trim() ?? "";
}

export function getSiteIdentity(siteId: number): SiteIdentity {
  const row = getSiteRow(siteId);
  const fallbackName = row?.name?.trim() || DEFAULT_SITE_NAME;
  const siteName = trimmedSetting(siteId, SITE_NAME_KEY) || fallbackName;

  return {
    siteId,
    siteName,
    seoTitle:
      trimmedSetting(siteId, SEO_TITLE_KEY) ||
      `${siteName} | Kurumsal Promosyon Ürünleri`,
    seoDescription:
      trimmedSetting(siteId, SEO_DESCRIPTION_KEY) || DEFAULT_SEO_DESCRIPTION,
    ogImageUrl: trimmedSetting(siteId, OG_IMAGE_KEY) || DEFAULT_OG_IMAGE,
    logoUrl: trimmedSetting(siteId, LOGO_URL_KEY) || null,
  };
}

export function getSiteDisplayName(siteId: number): string {
  return getSiteIdentity(siteId).siteName;
}

export function siteExists(siteId: number): boolean {
  return getSiteRow(siteId) !== null;
}
