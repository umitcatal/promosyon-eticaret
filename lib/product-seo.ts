import { db } from "./db";

export type ProductSeoFields = {
  meta_title: string | null;
  meta_description: string | null;
};

function clean(value: string | null | undefined): string | null {
  const text = String(value ?? "").trim();
  return text === "" ? null : text;
}

export function getProductSeoOverride(
  siteId: number,
  productId: number
): ProductSeoFields | null {
  const row = db
    .prepare(
      "SELECT meta_title, meta_description FROM product_site_seo WHERE site_id = ? AND product_id = ?"
    )
    .get(siteId, productId) as ProductSeoFields | undefined;
  return row ?? null;
}

export function resolveProductSeo(
  siteId: number,
  productId: number,
  canonical: ProductSeoFields
): ProductSeoFields {
  const override = getProductSeoOverride(siteId, productId);
  return {
    meta_title: override?.meta_title ?? canonical.meta_title,
    meta_description:
      override?.meta_description ?? canonical.meta_description,
  };
}

export function saveProductSeoOverride(
  siteId: number,
  productId: number,
  submitted: ProductSeoFields,
  canonical: ProductSeoFields
): void {
  const metaTitle = clean(submitted.meta_title);
  const metaDescription = clean(submitted.meta_description);
  const titleOverride =
    metaTitle && metaTitle !== clean(canonical.meta_title) ? metaTitle : null;
  const descriptionOverride =
    metaDescription && metaDescription !== clean(canonical.meta_description)
      ? metaDescription
      : null;

  if (!titleOverride && !descriptionOverride) {
    db.prepare(
      "DELETE FROM product_site_seo WHERE site_id = ? AND product_id = ?"
    ).run(siteId, productId);
    return;
  }

  db.prepare(
    `INSERT INTO product_site_seo
       (site_id, product_id, meta_title, meta_description, updated_at)
     VALUES (?, ?, ?, ?, datetime('now'))
     ON CONFLICT(site_id, product_id) DO UPDATE
     SET meta_title = excluded.meta_title,
         meta_description = excluded.meta_description,
         updated_at = datetime('now')`
  ).run(siteId, productId, titleOverride, descriptionOverride);
}
