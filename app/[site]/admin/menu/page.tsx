import {
  MenuManager,
  type MenuManagerItem,
  type MenuPageOption,
} from "@/components/admin/menu-manager";
import {
  FooterMenuManager,
  type FooterMenuGroupData,
} from "@/components/admin/footer-menu-manager";
import { db } from "@/lib/db";
import { getAdminSiteId } from "@/lib/site-request";

export const instant = false;

export const metadata = {
  title: "Menü",
};

export default async function AdminMenuPage() {
  const siteId = await getAdminSiteId();
  const items = db
    .prepare(
      `SELECT m.*, p.title AS page_title, p.slug AS page_slug
       FROM menu_items m
       LEFT JOIN pages p ON p.id = m.page_id AND p.site_id = m.site_id
       WHERE m.site_id = ? AND m.group_id IS NULL
       ORDER BY m.sort_order, m.id`
    )
    .all(siteId) as MenuManagerItem[];

  const pages = db
    .prepare(
      "SELECT id, title, slug, active FROM pages WHERE site_id = ? ORDER BY title COLLATE NOCASE"
    )
    .all(siteId) as MenuPageOption[];

  const groups = db
    .prepare(
      "SELECT id, title FROM menu_groups WHERE site_id = ? ORDER BY sort_order, id"
    )
    .all(siteId) as { id: number; title: string }[];

  const footerItems = db
    .prepare(
      `SELECT m.*, p.title AS page_title, p.slug AS page_slug
       FROM menu_items m
       LEFT JOIN pages p ON p.id = m.page_id AND p.site_id = m.site_id
       WHERE m.site_id = ? AND m.group_id IS NOT NULL
       ORDER BY m.sort_order, m.id`
    )
    .all(siteId) as MenuManagerItem[];

  const itemsByGroup = new Map<number, MenuManagerItem[]>();
  for (const item of footerItems) {
    if (item.group_id === null) continue;
    const list = itemsByGroup.get(item.group_id) ?? [];
    list.push(item);
    itemsByGroup.set(item.group_id, list);
  }

  const footerGroups: FooterMenuGroupData[] = groups.map((group) => ({
    id: group.id,
    title: group.title,
    items: itemsByGroup.get(group.id) ?? [],
  }));

  return (
    <div className="space-y-10">
      <section className="space-y-6">
        <div>
          <h2 className="text-lg font-bold text-zinc-900">Header Menüsü</h2>
          <p className="text-sm text-zinc-500">
            {items.length} öğe • Sitedeki üst menüyü ve mega menüyü buradan
            yönetin
          </p>
        </div>

        <MenuManager items={items} pages={pages} />
      </section>

      <section className="space-y-6">
        <div>
          <h2 className="text-lg font-bold text-zinc-900">Footer Menüsü</h2>
          <p className="text-sm text-zinc-500">
            {footerGroups.length} başlık • Footer&apos;da gösterilecek başlık
            sütunlarını ve altındaki sayfa/bağlantıları buradan yönetin
          </p>
        </div>

        <FooterMenuManager groups={footerGroups} pages={pages} />
      </section>
    </div>
  );
}
