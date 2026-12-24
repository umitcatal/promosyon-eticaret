import { db } from "./db";
import { descriptionToText, firstImage, parseImages } from "./format";
import { siteVisibleWhere } from "./product-visibility";
import { formatProductIdentity } from "./product-affix";
import { getProductAffixSettings } from "./site-settings";
import { getActiveMinQuantityRules, resolveMinQuantity } from "./min-quantities";
import { getCategorySiteContentMap } from "./category-site-content";
import { getProductNotes } from "./catalog-store";
import { getVatRate } from "./queries";
import type { CatalogConfig } from "./catalog-types";

export type CatalogVariantData = {
  id: number;
  name: string | null;
  price: number | null;
  basePrice: number | null;
  stock: number | null;
};

export type CatalogProductData = {
  id: number;
  code: string;
  name: string;
  description: string;
  images: string[];
  variants: CatalogVariantData[];
  minQuantity: number;
  note: string;
  categoryId: number | null;
  stock: number | null;
};

export type CatalogSectionData = {
  categoryName: string | null;
  bannerImage: string | null;
  products: CatalogProductData[];
};

export type CatalogLoadResult = {
  sections: CatalogSectionData[];
  productCount: number;
  categoryNames: string[];
  vatRate: number;
};

export type CatalogProductOption = {
  id: number;
  code: string;
  name: string;
  stock: number | null;
  image: string | null;
};

type CategoryInfo = {
  id: number;
  name: string;
  image_url: string | null;
  sort_order: number;
};

type ProductRow = {
  id: number;
  code: string;
  name: string;
  description: string | null;
  category_id: number | null;
  images: string;
  primary_image: string | null;
};

type VariantRow = {
  id: number;
  product_id: number;
  attr_name: string | null;
  price: number | null;
  base_price: number | null;
  stock: number | null;
  images: string | null;
};

const MAX_PRODUCT_IMAGES = 4;

function resolveProductImages(
  primaryImage: string | null,
  ownImagesJson: string,
  variants: VariantRow[]
): string[] {
  const images: string[] = [];
  const seen = new Set<string>();
  const push = (raw: string | null | undefined) => {
    const url = raw?.trim();
    if (!url || seen.has(url) || images.length >= MAX_PRODUCT_IMAGES) return;
    seen.add(url);
    images.push(url);
  };

  push(primaryImage);
  const own = parseImages(ownImagesJson);
  if (own.length > 0) {
    for (const src of own) push(src);
    return images;
  }
  for (const variant of variants) {
    for (const src of parseImages(variant.images)) push(src);
  }
  return images;
}

function loadCategories(): Map<number, CategoryInfo> {
  const rows = db
    .prepare("SELECT id, name, image_url, sort_order FROM categories")
    .all() as CategoryInfo[];
  return new Map(rows.map((row) => [row.id, row]));
}

function loadDescriptions(siteId: number): Map<number, string> {
  const rows = db
    .prepare(
      "SELECT product_id, description FROM product_site_descriptions WHERE site_id = ?"
    )
    .all(siteId) as { product_id: number; description: string }[];
  const map = new Map<number, string>();
  for (const row of rows) {
    const text = row.description?.trim();
    if (text) map.set(row.product_id, text);
  }
  return map;
}

export function loadCatalogSections(
  siteId: number,
  config: CatalogConfig
): CatalogLoadResult {
  const categories = loadCategories();
  const contentMap = getCategorySiteContentMap(siteId);
  const descriptionOverrides = loadDescriptions(siteId);
  const affix = getProductAffixSettings(siteId);
  const rules = getActiveMinQuantityRules();
  const vatRate = getVatRate();

  const { scope } = config;
  const params: unknown[] = [];
  let condition = "";
  let join = "";
  let orderBy = "p.name COLLATE NOCASE";

  if (scope.mode === "categories") {
    params.push(...scope.categoryIds);
    condition = `AND p.category_id IN (${scope.categoryIds.map(() => "?").join(", ")})`;
    join = "LEFT JOIN categories c ON c.id = p.category_id";
    orderBy = "c.sort_order, c.name COLLATE NOCASE, p.name COLLATE NOCASE";
  } else if (scope.mode === "manual") {
    params.push(...scope.productIds);
    condition = `AND p.id IN (${scope.productIds.map(() => "?").join(", ")})`;
  }

  const rows = db
    .prepare(
      `SELECT p.id, p.code, p.name, p.description, p.category_id, p.images, p.primary_image
       FROM products p
       ${join}
       WHERE p.deleted_at IS NULL
         AND p.active = 1
         AND p.is_hidden = 0
         AND ${siteVisibleWhere(siteId, "p")}
         ${condition}
       ORDER BY ${orderBy}`
    )
    .all(...params) as ProductRow[];

  if (scope.mode === "manual") {
    const order = new Map(scope.productIds.map((id, index) => [id, index]));
    rows.sort(
      (a, b) =>
        (order.get(a.id) ?? Number.MAX_SAFE_INTEGER) -
        (order.get(b.id) ?? Number.MAX_SAFE_INTEGER)
    );
  }

  const productIds = rows.map((row) => row.id);
  const variantsByProduct = loadVariants(productIds);
  const notes = getProductNotes(siteId, productIds);

  const products: CatalogProductData[] = rows.map((row) => {
    const identity = formatProductIdentity(row.name, row.code, affix);
    const description = descriptionToText(
      descriptionOverrides.get(row.id) ?? row.description
    ).slice(0, 300);
    const variantRows = variantsByProduct.get(row.id) ?? [];
    const variants = variantRows.map((variant) => ({
      id: variant.id,
      name: variant.attr_name?.trim() || null,
      price: variant.price,
      basePrice: variant.base_price,
      stock: variant.stock,
    }));
    const minPrice = variants.reduce<number | null>((min, variant) => {
      if (variant.price === null) return min;
      return min === null ? variant.price : Math.min(min, variant.price);
    }, null);
    const minQuantity = resolveMinQuantity(
      row.id,
      row.category_id,
      minPrice,
      rules
    );
    const stock = variants.reduce<number | null>(
      (total, variant) =>
        variant.stock === null
          ? total
          : (total ?? 0) + variant.stock,
      null
    );
    return {
      id: row.id,
      code: identity.code,
      name: identity.name,
      description,
      images: resolveProductImages(
        row.primary_image,
        row.images,
        variantRows
      ),
      variants,
      minQuantity,
      note: notes.get(row.id) ?? "",
      categoryId: row.category_id,
      stock,
    };
  });

  const productCount = products.length;
  const categoryNames: string[] = [];
  const sections: CatalogSectionData[] = [];

  if (config.separators === "none") {
    sections.push({
      categoryName: null,
      bannerImage: null,
      products,
    });
    return { sections, productCount, categoryNames, vatRate };
  }

  const grouped = new Map<number | null, CatalogProductData[]>();
  for (const product of products) {
    if (!grouped.has(product.categoryId)) {
      grouped.set(product.categoryId, []);
    }
    grouped.get(product.categoryId)?.push(product);
  }

  const orderedKeys = [...grouped.keys()].sort((a, b) => {
    if (a === null) return 1;
    if (b === null) return -1;
    const catA = categories.get(a);
    const catB = categories.get(b);
    const bySort =
      (catA?.sort_order ?? 0) - (catB?.sort_order ?? 0);
    if (bySort !== 0) return bySort;
    return (catA?.name ?? "").localeCompare(catB?.name ?? "", "tr");
  });

  for (const categoryId of orderedKeys) {
    const category = categoryId !== null ? categories.get(categoryId) : undefined;
    const override =
      categoryId !== null ? contentMap.get(categoryId) : undefined;
    const name = category
      ? (override?.name?.trim() || category.name.trim())
      : "Diğer";
    const banner = category
      ? (override?.image_url?.trim() || category.image_url?.trim() || null)
      : null;
    categoryNames.push(name);
    sections.push({
      categoryName: name,
      bannerImage: banner,
      products: grouped.get(categoryId) ?? [],
    });
  }

  return { sections, productCount, categoryNames, vatRate };
}

function loadVariants(productIds: number[]): Map<number, VariantRow[]> {
  const result = new Map<number, VariantRow[]>();
  if (productIds.length === 0) return result;
  const placeholders = productIds.map(() => "?").join(", ");
  const rows = db
    .prepare(
      `SELECT id, product_id, attr_name, price, base_price, stock, images
       FROM variants
       WHERE product_id IN (${placeholders})
         AND active = 1 AND is_hidden = 0
       ORDER BY id`
    )
    .all(...productIds) as VariantRow[];
  for (const row of rows) {
    const list = result.get(row.product_id);
    if (list) list.push(row);
    else result.set(row.product_id, [row]);
  }
  return result;
}

export function fetchCatalogProductOptions(
  siteId: number
): CatalogProductOption[] {
  const rows = db
    .prepare(
      `SELECT p.id, p.code, p.name, p.primary_image,
        CASE
          WHEN p.images IS NOT NULL AND p.images <> '[]' THEN p.images
          ELSE (SELECT v.images FROM variants v
            WHERE v.product_id = p.id AND v.active = 1 AND v.is_hidden = 0
              AND v.images <> '[]'
            ORDER BY v.id LIMIT 1)
        END AS first_images,
        (SELECT SUM(v.stock) FROM variants v
          WHERE v.product_id = p.id AND v.active = 1 AND v.is_hidden = 0) AS stock
       FROM products p
       WHERE p.deleted_at IS NULL
         AND p.active = 1
         AND p.is_hidden = 0
         AND ${siteVisibleWhere(siteId, "p")}
       ORDER BY p.name COLLATE NOCASE`
    )
    .all() as (Pick<ProductRow, "id" | "code" | "name" | "primary_image"> & {
      first_images: string | null;
      stock: number | null;
    })[];
  return rows.map((row) => ({
    id: row.id,
    code: row.code,
    name: row.name,
    stock: row.stock,
    image: row.primary_image?.trim() || firstImage(row.first_images),
  }));
}
