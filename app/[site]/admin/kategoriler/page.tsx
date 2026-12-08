import { AdminCategoryList } from "@/components/admin/category-list";
import { type CategoryAdminRow } from "@/components/admin/category-form";
import { db } from "@/lib/db";
import { siteVisibleWhere } from "@/lib/product-visibility";
import { getAdminSiteId } from "@/lib/site-request";

export const instant = false;

export const metadata = {
  title: "Kategoriler",
};

export default async function AdminCategoriesPage() {
  const siteId = await getAdminSiteId();
  const rows = db
    .prepare(
      `SELECT c.*, p.name AS parent_name,
        csc.name AS site_name,
        csc.description AS site_description,
        csc.image_url AS site_image_url,
        csc.meta_title AS site_meta_title,
        csc.meta_description AS site_meta_description,
        csc.show_on_home AS site_show_on_home,
        csc.sort_order AS site_sort_order,
        (SELECT COUNT(*) FROM products pr
          WHERE pr.category_id = c.id AND pr.active = 1
            AND ${siteVisibleWhere(siteId, "pr")}) AS product_count
       FROM categories c
       LEFT JOIN categories p ON p.id = c.parent_id
       LEFT JOIN category_site_content csc
         ON csc.category_id = c.id AND csc.site_id = ?
       ORDER BY COALESCE(p.name, c.name), c.name`
    )
    .all(siteId) as CategoryAdminRow[];

  return <AdminCategoryList rows={rows} />;
}
