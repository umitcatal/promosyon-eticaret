import { db } from "./db";
import type { Category } from "./types";

export type CategorySiteContentRow = {
  category_id: number;
  name: string | null;
  description: string | null;
  image_url: string | null;
  meta_title: string | null;
  meta_description: string | null;
  show_on_home: number | null;
  sort_order: number | null;
};

export type CategoryWithContent = Category & { description: string | null };

export type CategorySiteContentInput = {
  name: string | null;
  description: string | null;
  imageUrl: string | null;
  metaTitle: string | null;
  metaDescription: string | null;
  showOnHome: boolean | null;
  sortOrder: number | null;
};

function cleanText(value: string | null | undefined): string | null {
  const text = value?.trim();
  return text ? text : null;
}

export function getCategorySiteContentMap(
  siteId: number
): Map<number, CategorySiteContentRow> {
  const rows = db
    .prepare("SELECT * FROM category_site_content WHERE site_id = ?")
    .all(siteId) as CategorySiteContentRow[];
  return new Map(rows.map((row) => [row.category_id, row]));
}

export function getCategorySiteContent(
  siteId: number,
  categoryId: number
): CategorySiteContentRow | null {
  const row = db
    .prepare(
      "SELECT * FROM category_site_content WHERE site_id = ? AND category_id = ?"
    )
    .get(siteId, categoryId) as CategorySiteContentRow | undefined;
  return row ?? null;
}

export function applyCategorySiteContent<T extends Category>(
  category: T,
  override: CategorySiteContentRow | undefined
): T & { description: string | null } {
  if (!override) return { ...category, description: null };

  return {
    ...category,
    name: cleanText(override.name) ?? category.name,
    description: cleanText(override.description),
    image_url: cleanText(override.image_url) ?? category.image_url,
    meta_title: cleanText(override.meta_title) ?? category.meta_title,
    meta_description:
      cleanText(override.meta_description) ?? category.meta_description,
    show_on_home: override.show_on_home ?? category.show_on_home,
    sort_order: override.sort_order ?? category.sort_order,
  };
}

export function saveCategorySiteContent(
  siteId: number,
  categoryId: number,
  input: CategorySiteContentInput
): void {
  const name = cleanText(input.name);
  const description = cleanText(input.description);
  const imageUrl = cleanText(input.imageUrl);
  const metaTitle = cleanText(input.metaTitle);
  const metaDescription = cleanText(input.metaDescription);
  const showOnHome = input.showOnHome === null ? null : input.showOnHome ? 1 : 0;
  const sortOrder = input.sortOrder;

  const empty =
    name === null &&
    description === null &&
    imageUrl === null &&
    metaTitle === null &&
    metaDescription === null &&
    showOnHome === null &&
    sortOrder === null;

  if (empty) {
    deleteCategorySiteContent(siteId, categoryId);
    return;
  }

  db.prepare(
    `INSERT INTO category_site_content
       (site_id, category_id, name, description, image_url, meta_title,
        meta_description, show_on_home, sort_order, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
     ON CONFLICT(site_id, category_id) DO UPDATE SET
       name = excluded.name,
       description = excluded.description,
       image_url = excluded.image_url,
       meta_title = excluded.meta_title,
       meta_description = excluded.meta_description,
       show_on_home = excluded.show_on_home,
       sort_order = excluded.sort_order,
       updated_at = datetime('now')`
  ).run(
    siteId,
    categoryId,
    name,
    description,
    imageUrl,
    metaTitle,
    metaDescription,
    showOnHome,
    sortOrder
  );
}

export function deleteCategorySiteContent(
  siteId: number,
  categoryId: number
): void {
  db.prepare(
    "DELETE FROM category_site_content WHERE site_id = ? AND category_id = ?"
  ).run(siteId, categoryId);
}
