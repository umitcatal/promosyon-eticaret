import { db } from "./db";
import { siteVisibleWhere } from "./product-visibility";

const STATIC_PATHS = new Set([
  "/",
  "/urunler",
  "/sepet",
  "/giris",
  "/kayit",
  "/arama",
  "/hesabim",
  "/referanslar",
  "/admin",
]);

const CONTENT_PREFIXES = new Set(["kategori", "urun", "koleksiyon"]);

function decodeSegment(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/**
 * Proxy'de gerçek 404 üretebilmek için hızlı varlık kontrolü. Yalnız içerik
 * rotalarını denetler; bilinmeyen derin yollar uygulamaya bırakılır.
 */
export function contentPathExists(siteId: number, pathname: string): boolean {
  const parts = pathname.split("/").filter(Boolean);
  if (parts.length === 0) return true;

  if (parts.length === 1) {
    const segment = decodeSegment(parts[0]);
    if (STATIC_PATHS.has(`/${segment}`)) return true;
    return Boolean(
      db
        .prepare(
          "SELECT 1 FROM pages WHERE site_id = ? AND slug = ? AND active = 1"
        )
        .get(siteId, segment)
    );
  }

  if (parts.length !== 2) return true;
  const [prefix, rawSlug] = parts;
  if (!CONTENT_PREFIXES.has(prefix)) return true;
  const slug = decodeSegment(rawSlug);

  if (prefix === "kategori") {
    return Boolean(
      db
        .prepare("SELECT 1 FROM categories WHERE slug = ? AND active = 1")
        .get(slug)
    );
  }
  if (prefix === "urun") {
    return Boolean(
      db
        .prepare(
          `SELECT 1 FROM products p
           WHERE p.slug = ? AND p.active = 1 AND ${siteVisibleWhere(siteId, "p")}`
        )
        .get(slug)
    );
  }
  return Boolean(
    db
      .prepare(
        "SELECT 1 FROM collections WHERE site_id = ? AND slug = ? AND active = 1"
      )
      .get(siteId, slug)
  );
}
