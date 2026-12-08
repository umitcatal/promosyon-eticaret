import { db } from "./db";

// siteId always comes from parseSiteId()/DB, so embedding it as a literal keeps
// the SQL free of extra positional parameters. Prepared statements are cached
// per site, which is fine because there are only a handful of sites.
function siteLiteral(siteId: number): number {
  if (!Number.isInteger(siteId) || siteId <= 0) {
    throw new Error(`Geçersiz site kimliği: ${siteId}`);
  }
  return siteId;
}

export function siteHiddenExpr(siteId: number, productAlias = "p"): string {
  const id = siteLiteral(siteId);
  return `COALESCE((SELECT psv.is_hidden FROM product_site_visibility psv
    WHERE psv.site_id = ${id} AND psv.product_id = ${productAlias}.id),
    ${productAlias}.is_hidden)`;
}

export function siteFeaturedExpr(siteId: number, productAlias = "p"): string {
  const id = siteLiteral(siteId);
  return `COALESCE((SELECT psv.is_featured FROM product_site_visibility psv
    WHERE psv.site_id = ${id} AND psv.product_id = ${productAlias}.id),
    ${productAlias}.is_featured)`;
}

export function siteVisibleWhere(siteId: number, productAlias = "p"): string {
  return `${siteHiddenExpr(siteId, productAlias)} = 0`;
}

export function siteFeaturedWhere(siteId: number, productAlias = "p"): string {
  return `${siteFeaturedExpr(siteId, productAlias)} = 1`;
}

export type ProductSiteVisibility = {
  is_hidden: number | null;
  is_featured: number | null;
};

export function getProductSiteVisibility(
  siteId: number,
  productId: number
): ProductSiteVisibility | null {
  const row = db
    .prepare(
      "SELECT is_hidden, is_featured FROM product_site_visibility WHERE site_id = ? AND product_id = ?"
    )
    .get(siteId, productId) as ProductSiteVisibility | undefined;
  return row ?? null;
}

export function saveProductSiteVisibility(
  siteId: number,
  productId: number,
  isHidden: boolean | null,
  isFeatured: boolean | null
): void {
  if (isHidden === null && isFeatured === null) {
    db.prepare(
      "DELETE FROM product_site_visibility WHERE site_id = ? AND product_id = ?"
    ).run(siteId, productId);
    return;
  }

  db.prepare(
    `INSERT INTO product_site_visibility
       (site_id, product_id, is_hidden, is_featured, updated_at)
     VALUES (?, ?, ?, ?, datetime('now'))
     ON CONFLICT(site_id, product_id) DO UPDATE SET
       is_hidden = excluded.is_hidden,
       is_featured = excluded.is_featured,
       updated_at = datetime('now')`
  ).run(
    siteId,
    productId,
    isHidden === null ? null : isHidden ? 1 : 0,
    isFeatured === null ? null : isFeatured ? 1 : 0
  );
}

export function isProductAvailableToSite(
  siteId: number,
  productId: number
): boolean {
  const row = db
    .prepare(
      `SELECT p.active, ${siteHiddenExpr(siteId, "p")} AS is_hidden
       FROM products p
       WHERE p.id = ?`
    )
    .get(productId) as { active: number; is_hidden: number } | undefined;
  return Boolean(row && row.active === 1 && row.is_hidden === 0);
}
