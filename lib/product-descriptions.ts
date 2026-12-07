import { db } from "./db";
import { descriptionToText } from "./format";

export function getProductDescriptionOverride(
  siteId: number,
  productId: number
): string | null {
  const row = db
    .prepare(
      "SELECT description FROM product_site_descriptions WHERE site_id = ? AND product_id = ?"
    )
    .get(siteId, productId) as { description: string } | undefined;
  return row?.description ?? null;
}

export function resolveProductDescription(
  siteId: number,
  productId: number,
  canonicalDescription: string | null
): string | null {
  return (
    getProductDescriptionOverride(siteId, productId) ?? canonicalDescription
  );
}

export function saveProductDescriptionOverride(
  siteId: number,
  productId: number,
  description: string | null,
  canonicalDescription: string | null
): void {
  const value = String(description ?? "").trim() || null;
  if (!value || value === descriptionToText(canonicalDescription)) {
    db.prepare(
      "DELETE FROM product_site_descriptions WHERE site_id = ? AND product_id = ?"
    ).run(siteId, productId);
    return;
  }

  db.prepare(
    `INSERT INTO product_site_descriptions (site_id, product_id, description, updated_at)
     VALUES (?, ?, ?, datetime('now'))
     ON CONFLICT(site_id, product_id) DO UPDATE
     SET description = excluded.description, updated_at = datetime('now')`
  ).run(siteId, productId, value);
}
