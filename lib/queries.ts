import { cacheLife, cacheTag } from "next/cache";
import { getGoogleTagIdSetting, type GoogleTagId } from "./analytics";
import { db, getSetting } from "./db";
import { readCatalogSettings } from "./catalog-settings";
import { firstImage, parseImages } from "./format";
import {
  clampItemLimit,
  isBannerAspect,
  isBannerLayout,
  isBannerWidth,
  isHomeWidgetType,
  parseHomeWidgetConfig,
} from "./home-widgets";
import { foldTr, normalizeSearchQuery, toLikePatterns, toSearchTerms } from "./search-fold";
import { resolveProductDescription } from "./product-descriptions";
import { resolveProductSeo } from "./product-seo";
import { readSearchPlaceholderSettings } from "./search-placeholder-settings";
import type { SearchPlaceholderSettings } from "./search-placeholder";
import {
  siteFeaturedExpr,
  siteVisibleWhere,
} from "./product-visibility";
import {
  applyCategorySiteContent,
  getCategorySiteContentMap,
  type CategoryWithContent,
} from "./category-site-content";
import { siteTag } from "./cache-tags";
import { getCurrentSiteId } from "./site-context";
import {
  getProductAffixSettings,
  getSiteSetting,
  getSiteLogoWidths,
  readProductListSettings,
  readSliderSettings,
} from "./site-settings";
import {
  formatProductIdentity,
  type ProductAffixSettings,
} from "./product-affix";
import type {
  Category,
  CategoryNode,
  CategoryOption,
  CategoryTreeItem,
  ClientReference,
  Collection,
  CollectionProductOption,
  CollectionSummary,
  FooterMenuGroup,
  HomeWidgetBanner,
  HomeWidgetRow,
  HomeWidgetWithBanners,
  MenuItem,
  MenuNavItem,
  Page,
  ProductListItem,
  ProductOption,
  ProductRow,
  SearchCategoryItem,
  SearchProductItem,
  SearchTypeaheadResult,
  SliderItem,
  SliderSettings,
  VariantRow,
} from "./types";
import { parseVatRate, VAT_RATE_SETTING_KEY } from "./vat";
import type { QuoteContact } from "./quote";
import { readQuoteContact, readSiteContact, type SiteContact } from "./quote-contact";
import type { WhatsAppSupport } from "./whatsapp";
import { readWhatsAppSupport } from "./whatsapp-settings";
import {
  DEFAULT_PRODUCT_PAGE_SIZE,
  normalizeProductPageSize,
  type ProductListSettings,
} from "./product-list-settings";

export const PAGE_SIZE = DEFAULT_PRODUCT_PAGE_SIZE;

const FIRST_IMAGES_COLUMN = `
  CASE
    WHEN p.primary_image IS NOT NULL AND TRIM(p.primary_image) <> ''
      THEN json_array(TRIM(p.primary_image))
    WHEN p.images IS NOT NULL AND p.images <> '[]' THEN p.images
    ELSE (SELECT v.images FROM variants v
      WHERE v.product_id = p.id AND v.active = 1 AND v.is_hidden = 0
        AND v.images <> '[]'
      ORDER BY v.id LIMIT 1)
  END AS first_images
`;

export const PRODUCT_LIST_COLUMNS = `
  p.*,
  (SELECT MIN(v.price) FROM variants v
    WHERE v.product_id = p.id AND v.price IS NOT NULL AND v.active = 1 AND v.is_hidden = 0) AS min_price,
  (SELECT MAX(v.price) FROM variants v
    WHERE v.product_id = p.id AND v.price IS NOT NULL AND v.active = 1 AND v.is_hidden = 0) AS max_price,
  (SELECT MIN(v.base_price) FROM variants v
    WHERE v.product_id = p.id AND v.base_price IS NOT NULL AND v.active = 1 AND v.is_hidden = 0) AS min_base_price,
  (SELECT MAX(v.base_price) FROM variants v
    WHERE v.product_id = p.id AND v.base_price IS NOT NULL AND v.active = 1 AND v.is_hidden = 0) AS max_base_price,
  (SELECT COUNT(*) FROM variants v
    WHERE v.product_id = p.id AND v.active = 1 AND v.is_hidden = 0) AS variant_count,
  ${FIRST_IMAGES_COLUMN}
`;

const SEARCH_PRODUCT_COLUMNS = `
  p.id, p.code, p.name, p.slug,
  (SELECT MIN(v.price) FROM variants v
    WHERE v.product_id = p.id AND v.price IS NOT NULL AND v.active = 1 AND v.is_hidden = 0) AS min_price,
  (SELECT MAX(v.price) FROM variants v
    WHERE v.product_id = p.id AND v.price IS NOT NULL AND v.active = 1 AND v.is_hidden = 0) AS max_price,
  (SELECT MIN(v.base_price) FROM variants v
    WHERE v.product_id = p.id AND v.base_price IS NOT NULL AND v.active = 1 AND v.is_hidden = 0) AS min_base_price,
  (SELECT MAX(v.base_price) FROM variants v
    WHERE v.product_id = p.id AND v.base_price IS NOT NULL AND v.active = 1 AND v.is_hidden = 0) AS max_base_price,
  ${FIRST_IMAGES_COLUMN}
`;

const FORMATTED_PRODUCT_CODE_SQL = `CASE ?
  WHEN 'prefix' THEN ? || '-' || p.code
  WHEN 'suffix' THEN p.code || '-' || ?
  ELSE p.code
END`;

// Mirror of formatProductName: the displayed name joins the formatted code to
// the name, replacing a leading standalone canonical code instead of duplicating it.
const FORMATTED_PRODUCT_NAME_SQL = `${FORMATTED_PRODUCT_CODE_SQL} || CASE
  WHEN p.code <> ''
    AND tr_fold(SUBSTR(p.name, 1, LENGTH(p.code))) = tr_fold(p.code)
    AND (
      LENGTH(p.name) = LENGTH(p.code)
      OR SUBSTR(p.name, LENGTH(p.code) + 1, 1) IN (' ', CHAR(9), CHAR(10), CHAR(13))
    )
  THEN SUBSTR(p.name, LENGTH(p.code) + 1)
  ELSE ' ' || p.name
END`;

function productSearchTargets(includeTags: boolean): string {
  const tagsClause = includeTags
    ? " OR tr_fold(p.tags) LIKE ? ESCAPE '\\'"
    : "";
  return `(
  tr_fold(p.name) LIKE ? ESCAPE '\\'
  OR tr_fold(${FORMATTED_PRODUCT_NAME_SQL}) LIKE ? ESCAPE '\\'
  OR tr_fold(${FORMATTED_PRODUCT_CODE_SQL}) LIKE ? ESCAPE '\\'${tagsClause}
)`;
}

function productSearchWhere(
  siteId: number,
  patternCount: number,
  includeTags = false
): string {
  // Every query word must match one of the targets (AND of per-word groups).
  const targets = Array.from({ length: patternCount }, () =>
    productSearchTargets(includeTags)
  ).join(" AND ");
  return `p.active = 1 AND ${siteVisibleWhere(siteId, "p")} AND (${targets})`;
}

function productSearchParams(
  patterns: string[],
  settings: ProductAffixSettings,
  includeTags = false
): string[] {
  const affixParams = [
    settings.affix ? settings.mode : "",
    settings.affix,
    settings.affix,
  ];
  const params: string[] = [];
  for (const pattern of patterns) {
    // Param order must match the LIKE targets in productSearchWhere.
    params.push(pattern); // p.name
    params.push(...affixParams); // display-name expression (embedded formatted code)
    params.push(pattern); // display name
    params.push(...affixParams); // formatted code
    params.push(pattern); // formatted code
    if (includeTags) params.push(pattern); // tags
  }
  return params;
}

const SORT_OPTIONS: Record<string, string> = {
  newest: "p.id DESC",
  name: "p.name COLLATE NOCASE ASC",
  price_asc: "min_price IS NULL, min_price ASC",
  price_desc: "min_price IS NULL, min_price DESC",
};

function normalizeSort(sort: string | undefined): string {
  if (sort && sort in SORT_OPTIONS) return sort;
  return "newest";
}

function normalizePage(page: number | undefined): number {
  if (!page || !Number.isFinite(page) || page < 1) return 1;
  return Math.floor(page);
}

const COLLECTION_MEMBERS_CTE = `
  WITH members AS (
    SELECT cp.product_id AS product_id, 0 AS bucket, cp.sort_order AS manual_order
    FROM collection_products cp
    WHERE cp.collection_id = ?
    UNION ALL
    SELECT p.id AS product_id, 1 AS bucket, 0 AS manual_order
    FROM products p
    JOIN collection_categories cc
      ON cc.category_id = p.category_id AND cc.collection_id = ?
    WHERE p.active = 1 AND p.is_hidden = 0
      AND NOT EXISTS (
        SELECT 1 FROM collection_products cp2
        WHERE cp2.collection_id = ? AND cp2.product_id = p.id
      )
  )`;

const COLLECTION_MEMBERS_CTE_WITH_CHILDREN = `
  WITH RECURSIVE collection_category_tree(category_id) AS (
    SELECT cc.category_id
    FROM collection_categories cc
    WHERE cc.collection_id = ?
    UNION
    SELECT c.id
    FROM categories c
    JOIN collection_category_tree t ON c.parent_id = t.category_id
  ),
  members AS (
    SELECT cp.product_id AS product_id, 0 AS bucket, cp.sort_order AS manual_order
    FROM collection_products cp
    WHERE cp.collection_id = ?
    UNION ALL
    SELECT p.id AS product_id, 1 AS bucket, 0 AS manual_order
    FROM products p
    JOIN collection_category_tree t ON t.category_id = p.category_id
    WHERE p.active = 1 AND p.is_hidden = 0
      AND NOT EXISTS (
        SELECT 1 FROM collection_products cp2
        WHERE cp2.collection_id = ? AND cp2.product_id = p.id
      )
  )`;

function collectionMembersCte(includeChildren: boolean, siteId: number): string {
  const withChildren = COLLECTION_MEMBERS_CTE_WITH_CHILDREN.replace(
    "p.is_hidden = 0",
    siteVisibleWhere(siteId, "p")
  );
  const plain = COLLECTION_MEMBERS_CTE.replace(
    "p.is_hidden = 0",
    siteVisibleWhere(siteId, "p")
  );
  return includeChildren ? withChildren : plain;
}

function collectionMembersWhere(siteId: number): string {
  return COLLECTION_MEMBERS_WHERE.replace(
    "p.is_hidden = 0",
    siteVisibleWhere(siteId, "p")
  );
}

const COLLECTION_MEMBERS_WHERE = `
  FROM products p
  JOIN members m ON m.product_id = p.id
  WHERE p.active = 1 AND p.is_hidden = 0`;

const COLLECTION_MEMBERS_ORDER = `
  ORDER BY m.bucket ASC, m.manual_order ASC, p.id DESC`;

export function mapProductListRow(
  row: Record<string, unknown>,
  settings?: ProductAffixSettings
): ProductListItem {
  const firstImages = row.first_images as string | null;
  let image: string | null = null;
  if (firstImages) {
    try {
      const parsed = JSON.parse(firstImages) as unknown;
      if (Array.isArray(parsed) && typeof parsed[0] === "string") {
        image = parsed[0];
      }
    } catch {
      image = null;
    }
  }
  const product: ProductListItem = {
    ...(row as unknown as ProductRow),
    image,
    min_price: (row.min_price as number | null) ?? null,
    max_price: (row.max_price as number | null) ?? null,
    min_base_price: (row.min_base_price as number | null) ?? null,
    max_base_price: (row.max_base_price as number | null) ?? null,
    variant_count: (row.variant_count as number) ?? 0,
  };
  if (!settings) return product;

  return {
    ...product,
    ...formatProductIdentity(product.name, product.code, settings),
  };
}

function mapSearchProductRow(
  row: Record<string, unknown>,
  settings?: ProductAffixSettings
): SearchProductItem {
  const product = {
    id: row.id as number,
    code: row.code as string,
    name: row.name as string,
    slug: row.slug as string,
    image: firstImage(row.first_images as string | null),
    min_price: (row.min_price as number | null) ?? null,
    max_price: (row.max_price as number | null) ?? null,
    min_base_price: (row.min_base_price as number | null) ?? null,
    max_base_price: (row.max_base_price as number | null) ?? null,
  };
  if (!settings) return product;

  return {
    ...product,
    ...formatProductIdentity(product.name, product.code, settings),
  };
}

function fetchResolvedCategories(siteId: number): CategoryWithContent[] {
  const rows = db
    .prepare("SELECT * FROM categories WHERE active = 1")
    .all() as Category[];
  const overrides = getCategorySiteContentMap(siteId);
  const resolved = rows.map((row) =>
    applyCategorySiteContent(row, overrides.get(row.id))
  );
  resolved.sort(
    (a, b) =>
      a.sort_order - b.sort_order || a.name.localeCompare(b.name, "tr")
  );
  return resolved;
}

type CategoryNodeWithContent = Omit<CategoryNode, "children"> & {
  description: string | null;
  children: CategoryNodeWithContent[];
};

function buildCategoryNodes(
  categories: CategoryWithContent[]
): CategoryNodeWithContent[] {
  const byParent = new Map<number | null, CategoryWithContent[]>();
  for (const row of categories) {
    const list = byParent.get(row.parent_id) ?? [];
    list.push(row);
    byParent.set(row.parent_id, list);
  }

  function build(
    parentId: number | null,
    seen: Set<number>
  ): CategoryNodeWithContent[] {
    const list = byParent.get(parentId) ?? [];
    return list
      .filter((row) => !seen.has(row.id))
      .map((row) => {
        const nextSeen = new Set(seen).add(row.id);
        return { ...row, children: build(row.id, nextSeen) };
      });
  }

  return build(null, new Set());
}

export async function getCategoryTree(): Promise<CategoryNode[]> {
  "use cache";
  const siteId = await getCurrentSiteId();
  cacheLife("hours");
  cacheTag("catalog", siteTag(siteId, "catalog"));

  return buildCategoryNodes(fetchResolvedCategories(siteId));
}

export async function getHomeCategoryTree(): Promise<CategoryNode[]> {
  "use cache";
  const siteId = await getCurrentSiteId();
  cacheLife("hours");
  cacheTag("catalog", siteTag(siteId, "catalog"));

  const tree = buildCategoryNodes(fetchResolvedCategories(siteId));
  const selected: CategoryNodeWithContent[] = [];

  function collect(nodes: CategoryNodeWithContent[]): void {
    for (const node of nodes) {
      if (node.show_on_home === 1) selected.push(node);
      collect(node.children);
    }
  }

  collect(tree);
  // Hiç kategori işaretlenmemişse "Tüm kategoriler" vitrini boş kalmasın.
  return selected.length > 0 ? selected : tree;
}

export async function getCategorySidebarTree(): Promise<{
  nodes: CategoryTreeItem[];
  total: number;
}> {
  "use cache";
  const siteId = await getCurrentSiteId();
  cacheLife("hours");
  cacheTag("catalog", siteTag(siteId, "catalog"));

  const categories = fetchResolvedCategories(siteId);

  const counts = new Map<number, number>();
  const countRows = db
    .prepare(
      `SELECT p.category_id, COUNT(*) AS total FROM products p
       WHERE p.active = 1 AND ${siteVisibleWhere(siteId, "p")}
         AND p.category_id IS NOT NULL
       GROUP BY p.category_id`
    )
    .all() as { category_id: number; total: number }[];
  for (const row of countRows) counts.set(row.category_id, row.total);

  const byParent = new Map<number | null, CategoryWithContent[]>();
  for (const row of categories) {
    const list = byParent.get(row.parent_id) ?? [];
    list.push(row);
    byParent.set(row.parent_id, list);
  }

  function build(
    parentId: number | null,
    seen: Set<number>
  ): CategoryTreeItem[] {
    const list = byParent.get(parentId) ?? [];
    return list
      .filter((row) => !seen.has(row.id))
      .map((row) => {
        const nextSeen = new Set(seen).add(row.id);
        const children = build(row.id, nextSeen);
        return {
          ...row,
          children,
          product_count:
            (counts.get(row.id) ?? 0) +
            children.reduce((sum, child) => sum + child.product_count, 0),
        };
      });
  }

  const totalRow = db
    .prepare(
      `SELECT COUNT(*) AS total FROM products p
       WHERE p.active = 1 AND ${siteVisibleWhere(siteId, "p")}`
    )
    .get() as { total: number };

  return { nodes: build(null, new Set()), total: totalRow.total };
}

export async function getMenuNavItems(): Promise<MenuNavItem[]> {
  "use cache";
  const siteId = await getCurrentSiteId();
  cacheLife("hours");
  cacheTag("menu", siteTag(siteId, "menu"));

  const rows = db
    .prepare(
      `SELECT m.*, p.slug AS page_slug, p.active AS page_active
       FROM menu_items m
       LEFT JOIN pages p ON p.id = m.page_id AND p.site_id = m.site_id
       WHERE m.active = 1 AND m.site_id = ? AND m.group_id IS NULL
       ORDER BY m.sort_order, m.id`
    )
    .all(siteId) as (MenuItem & {
    page_slug: string | null;
    page_active: number | null;
  })[];

  const items: MenuNavItem[] = [];
  for (const row of rows) {
    let href: string | null = null;
    if (row.type === "categories") {
      href = "/urunler";
    } else if (row.type === "page") {
      if (!row.page_slug || row.page_active !== 1) continue;
      href = `/${row.page_slug}`;
    } else if (row.type === "link") {
      href = row.href?.trim() || null;
    }

    if (!href) continue;
    items.push({
      id: row.id,
      label: row.label,
      type: row.type,
      href,
      open_in_new_tab: row.open_in_new_tab === 1,
    });
  }

  return items;
}

export async function getPublishedPageBySlug(
  slug: string
): Promise<Page | null> {
  "use cache";
  const siteId = await getCurrentSiteId();
  cacheLife("hours");
  cacheTag("pages", siteTag(siteId, "pages"));

  const row = db
    .prepare(
      "SELECT * FROM pages WHERE site_id = ? AND slug = ? AND active = 1"
    )
    .get(siteId, slug) as Page | undefined;

  return row ?? null;
}

export async function getFooterMenuGroups(): Promise<FooterMenuGroup[]> {
  "use cache";
  const siteId = await getCurrentSiteId();
  cacheLife("hours");
  cacheTag("menu", siteTag(siteId, "menu"));

  const groups = db
    .prepare(
      "SELECT id, title FROM menu_groups WHERE site_id = ? ORDER BY sort_order, id"
    )
    .all(siteId) as { id: number; title: string }[];

  const rows = db
    .prepare(
      `SELECT m.*, p.slug AS page_slug, p.active AS page_active
       FROM menu_items m
       LEFT JOIN pages p ON p.id = m.page_id AND p.site_id = m.site_id
       WHERE m.active = 1 AND m.site_id = ? AND m.group_id IS NOT NULL
       ORDER BY m.sort_order, m.id`
    )
    .all(siteId) as (MenuItem & {
    page_slug: string | null;
    page_active: number | null;
  })[];

  const itemsByGroup = new Map<number, MenuNavItem[]>();
  for (const row of rows) {
    if (row.group_id === null) continue;
    if (row.type !== "link" && row.type !== "page") continue;

    let href: string | null = null;
    if (row.type === "page") {
      if (!row.page_slug || row.page_active !== 1) continue;
      href = `/${row.page_slug}`;
    } else {
      href = row.href?.trim() || null;
    }
    if (!href) continue;

    const list = itemsByGroup.get(row.group_id) ?? [];
    list.push({
      id: row.id,
      label: row.label,
      type: row.type,
      href,
      open_in_new_tab: row.open_in_new_tab === 1,
    });
    itemsByGroup.set(row.group_id, list);
  }

  return groups
    .map((group) => ({
      id: group.id,
      title: group.title,
      items: itemsByGroup.get(group.id) ?? [],
    }))
    .filter((group) => group.items.length > 0);
}

export async function getMenuItemsCount(): Promise<number> {
  "use cache";
  const siteId = await getCurrentSiteId();
  cacheLife("hours");
  cacheTag("menu", siteTag(siteId, "menu"));

  const row = db
    .prepare(
      "SELECT COUNT(*) AS total FROM menu_items WHERE site_id = ? AND group_id IS NULL"
    )
    .get(siteId) as {
    total: number;
  };

  return row.total;
}

export async function getHeaderCatalog() {
  "use cache";
  const siteId = await getCurrentSiteId();
  cacheLife("hours");
  cacheTag("settings", siteTag(siteId, "settings"));

  return readCatalogSettings(siteId);
}

export async function getSiteLogoUrl(): Promise<string | null> {
  "use cache";
  const siteId = await getCurrentSiteId();
  cacheLife("hours");
  cacheTag("settings", siteTag(siteId, "settings"));

  const url = getSiteSetting(siteId, "logo_url");
  return url && url.trim() ? url.trim() : null;
}

export async function getSiteLogoWidth(
  placement: "header" | "footer"
): Promise<number | null> {
  "use cache";
  const siteId = await getCurrentSiteId();
  cacheLife("hours");
  cacheTag("settings", siteTag(siteId, "settings"));

  const widths = getSiteLogoWidths(siteId);
  return placement === "header" ? widths.header : widths.footer;
}

export async function getGoogleTagId(): Promise<GoogleTagId | null> {
  "use cache";
  const siteId = await getCurrentSiteId();
  cacheLife("hours");
  cacheTag("settings", siteTag(siteId, "settings"));

  return getGoogleTagIdSetting(siteId);
}

export async function getWhatsAppSupport(): Promise<WhatsAppSupport> {
  "use cache";
  const siteId = await getCurrentSiteId();
  cacheLife("hours");
  cacheTag("settings", siteTag(siteId, "settings"));

  return readWhatsAppSupport(siteId);
}

export async function getSearchPlaceholder(): Promise<SearchPlaceholderSettings> {
  "use cache";
  const siteId = await getCurrentSiteId();
  cacheLife("hours");
  cacheTag("settings", siteTag(siteId, "settings"));

  return readSearchPlaceholderSettings(siteId);
}

export async function getQuoteContact(): Promise<QuoteContact> {
  "use cache";
  const siteId = await getCurrentSiteId();
  cacheLife("hours");
  cacheTag("settings", siteTag(siteId, "settings"));

  return readQuoteContact(siteId);
}

export async function getSiteContact(): Promise<SiteContact> {
  "use cache";
  const siteId = await getCurrentSiteId();
  cacheLife("hours");
  cacheTag("settings", siteTag(siteId, "settings"));

  return readSiteContact(siteId);
}

export async function getProductListSettings(): Promise<ProductListSettings> {
  "use cache";
  const siteId = await getCurrentSiteId();
  cacheLife("hours");
  cacheTag("settings", siteTag(siteId, "settings"));

  return readProductListSettings(siteId);
}

export function getVatRate(): number {
  return parseVatRate(getSetting(VAT_RATE_SETTING_KEY));
}

export function queryAllProducts(
  siteId: number,
  options: { page?: number; sort?: string; pageSize?: number } = {}
): {
  items: ProductListItem[];
  total: number;
  page: number;
  pageSize: number;
} {
  const affixSettings = getProductAffixSettings(siteId);
  const page = normalizePage(options.page);
  const pageSize = normalizeProductPageSize(options.pageSize);
  const orderBy = SORT_OPTIONS[normalizeSort(options.sort)];
  const offset = (page - 1) * pageSize;
  const where = `p.active = 1 AND ${siteVisibleWhere(siteId, "p")}`;

  const totalRow = db
    .prepare(`SELECT COUNT(*) AS total FROM products p WHERE ${where}`)
    .get() as { total: number };

  const rows = db
    .prepare(
      `SELECT ${PRODUCT_LIST_COLUMNS}
       FROM products p
       WHERE ${where}
       ORDER BY ${orderBy}
       LIMIT ? OFFSET ?`
    )
    .all(pageSize, offset) as Record<string, unknown>[];

  return {
    items: rows.map((row) => mapProductListRow(row, affixSettings)),
    total: totalRow.total,
    page,
    pageSize,
  };
}

export async function getAllProducts(
  options: { page?: number; sort?: string; pageSize?: number } = {}
): Promise<{
  items: ProductListItem[];
  total: number;
  page: number;
  pageSize: number;
}> {
  "use cache";
  const siteId = await getCurrentSiteId();
  cacheLife("hours");
  cacheTag("catalog", siteTag(siteId, "catalog"), siteTag(siteId, "settings"));

  return queryAllProducts(siteId, options);
}

export async function getCategoryBySlug(slug: string): Promise<{
  category: CategoryWithContent;
  parent: CategoryWithContent | null;
  children: CategoryWithContent[];
} | null> {
  "use cache";
  const siteId = await getCurrentSiteId();
  cacheLife("hours");
  cacheTag("catalog", siteTag(siteId, "catalog"));

  const canonical = db
    .prepare("SELECT * FROM categories WHERE slug = ? AND active = 1")
    .get(slug) as Category | undefined;
  if (!canonical) return null;

  const overrides = getCategorySiteContentMap(siteId);
  const category = applyCategorySiteContent(
    canonical,
    overrides.get(canonical.id)
  );

  const parentRow = category.parent_id
    ? ((db
        .prepare("SELECT * FROM categories WHERE id = ?")
        .get(category.parent_id) as Category | undefined) ?? null)
    : null;
  const parent = parentRow
    ? applyCategorySiteContent(parentRow, overrides.get(parentRow.id))
    : null;

  const childRows = db
    .prepare(
      "SELECT * FROM categories WHERE parent_id = ? AND active = 1 ORDER BY sort_order, name"
    )
    .all(category.id) as Category[];
  const children = childRows
    .map((row) => applyCategorySiteContent(row, overrides.get(row.id)))
    .sort(
      (a, b) =>
        a.sort_order - b.sort_order || a.name.localeCompare(b.name, "tr")
    );

  return { category, parent, children };
}

export function queryProductsByCategorySlug(
  siteId: number,
  slug: string,
  options: { page?: number; sort?: string; pageSize?: number } = {}
): {
  items: ProductListItem[];
  total: number;
  page: number;
  pageSize: number;
} | null {
  const affixSettings = getProductAffixSettings(siteId);
  const category = db
    .prepare("SELECT * FROM categories WHERE slug = ? AND active = 1")
    .get(slug) as Category | undefined;
  if (!category) return null;

  const children = db
    .prepare("SELECT id FROM categories WHERE parent_id = ? AND active = 1")
    .all(category.id) as { id: number }[];
  const categoryIds = [category.id, ...children.map((child) => child.id)];
  const placeholders = categoryIds.map(() => "?").join(", ");

  const sort = normalizeSort(options.sort);
  const page = normalizePage(options.page);
  const pageSize = normalizeProductPageSize(options.pageSize);
  const offset = (page - 1) * pageSize;

  const totalRow = db
    .prepare(
      `SELECT COUNT(*) AS total FROM products p
       WHERE p.active = 1 AND ${siteVisibleWhere(siteId, "p")}
         AND p.category_id IN (${placeholders})`
    )
    .get(...categoryIds) as { total: number };

  const rows = db
    .prepare(
      `SELECT ${PRODUCT_LIST_COLUMNS}
       FROM products p
       WHERE p.active = 1 AND ${siteVisibleWhere(siteId, "p")}
         AND p.category_id IN (${placeholders})
       ORDER BY ${SORT_OPTIONS[sort]}
       LIMIT ? OFFSET ?`
    )
    .all(...categoryIds, pageSize, offset) as Record<string, unknown>[];

  return {
    items: rows.map((row) => mapProductListRow(row, affixSettings)),
    total: totalRow.total,
    page,
    pageSize,
  };
}

export async function getProductsByCategorySlug(
  slug: string,
  options: { page?: number; sort?: string; pageSize?: number } = {}
): Promise<{
  items: ProductListItem[];
  total: number;
  page: number;
  pageSize: number;
} | null> {
  "use cache";
  const siteId = await getCurrentSiteId();
  cacheLife("hours");
  cacheTag("catalog", siteTag(siteId, "catalog"), siteTag(siteId, "settings"));

  return queryProductsByCategorySlug(siteId, slug, options);
}

export async function getProductBySlug(slug: string): Promise<{
  product: ProductRow & { data_updated_at: string };
  variants: VariantRow[];
  category: Category | null;
  parent: Category | null;
} | null> {
  "use cache";
  const siteId = await getCurrentSiteId();
  const affixSettings = getProductAffixSettings(siteId);
  cacheLife("hours");
  cacheTag("catalog", siteTag(siteId, "catalog"), siteTag(siteId, "settings"));

  const product = db
    .prepare(
      `SELECT * FROM products p
       WHERE p.slug = ? AND p.active = 1 AND ${siteVisibleWhere(siteId, "p")}`
    )
    .get(slug) as ProductRow | undefined;
  if (!product) return null;

  const description = resolveProductDescription(
    siteId,
    product.id,
    product.description
  );
  const seo = resolveProductSeo(siteId, product.id, {
    meta_title: product.meta_title,
    meta_description: product.meta_description,
  });

  const updatedRow = db
    .prepare(
      `SELECT MAX(ts) AS updated_at FROM (
         SELECT updated_at AS ts FROM products WHERE id = ?
         UNION ALL
         SELECT MAX(updated_at) FROM variants WHERE product_id = ?
         UNION ALL
         SELECT MAX(price_updated_at) FROM variants WHERE product_id = ?
         UNION ALL
         SELECT updated_at FROM product_site_descriptions
         WHERE site_id = ? AND product_id = ?
         UNION ALL
         SELECT updated_at FROM product_site_seo
         WHERE site_id = ? AND product_id = ?
         UNION ALL
         SELECT updated_at FROM product_site_visibility
         WHERE site_id = ? AND product_id = ?
       )`
    )
    .get(
      product.id,
      product.id,
      product.id,
      siteId,
      product.id,
      siteId,
      product.id,
      siteId,
      product.id
    ) as { updated_at: string | null };

  const variants = db
    .prepare(
      `SELECT * FROM variants
       WHERE product_id = ? AND active = 1 AND is_hidden = 0
       ORDER BY id`
    )
    .all(product.id) as VariantRow[];

  const category = product.category_id
    ? ((db
        .prepare("SELECT * FROM categories WHERE id = ?")
        .get(product.category_id) as Category | undefined) ?? null)
    : null;
  const parent = category?.parent_id
    ? ((db
        .prepare("SELECT * FROM categories WHERE id = ?")
        .get(category.parent_id) as Category | undefined) ?? null)
    : null;

  const primaryImage = product.primary_image?.trim();
  const images = primaryImage
    ? JSON.stringify([
        primaryImage,
        ...parseImages(product.images).filter((url) => url !== primaryImage),
      ])
    : product.images;

  return {
    product: {
      ...product,
      images,
      description,
      meta_title: seo.meta_title,
      meta_description: seo.meta_description,
      ...formatProductIdentity(product.name, product.code, affixSettings),
      data_updated_at: updatedRow.updated_at ?? product.updated_at,
    },
    variants,
    category,
    parent,
  };
}

export async function getProductListItemById(
  id: number,
  siteId: number
): Promise<ProductListItem | null> {
  "use cache";
  const affixSettings = getProductAffixSettings(siteId);
  cacheLife("hours");
  cacheTag("catalog", siteTag(siteId, "catalog"), siteTag(siteId, "settings"));

  const row = db
    .prepare(
      `SELECT ${PRODUCT_LIST_COLUMNS}
       FROM products p
       WHERE p.active = 1 AND ${siteVisibleWhere(siteId, "p")} AND p.id = ?`
    )
    .get(id) as Record<string, unknown> | undefined;

  return row ? mapProductListRow(row, affixSettings) : null;
}

export async function getSimilarProducts(
  productId: number,
  categoryId: number,
  limit = 12
): Promise<ProductListItem[]> {
  "use cache";
  const siteId = await getCurrentSiteId();
  const affixSettings = getProductAffixSettings(siteId);
  cacheLife("hours");
  cacheTag("catalog", siteTag(siteId, "catalog"), siteTag(siteId, "settings"));

  // Kök kategorilerde parent_id NULL olduğundan alt cümle NULL döner ve
  // `c.parent_id = NULL` hiçbir satırı eşleştirmez; sadece kendi kategorisi kalır.
  const categoryRows = db
    .prepare(
      `SELECT c.id FROM categories c
       WHERE c.active = 1 AND (
         c.id = ?
         OR c.parent_id = (SELECT parent_id FROM categories WHERE id = ?)
       )`
    )
    .all(categoryId, categoryId) as { id: number }[];

  if (categoryRows.length === 0) return [];
  const categoryIds = categoryRows.map((row) => row.id);
  const placeholders = categoryIds.map(() => "?").join(", ");

  const rows = db
    .prepare(
      `SELECT ${PRODUCT_LIST_COLUMNS}
       FROM products p
       WHERE p.active = 1 AND ${siteVisibleWhere(siteId, "p")} AND p.id <> ?
         AND p.category_id IN (${placeholders})
       ORDER BY (p.category_id = ?) DESC, ${siteFeaturedExpr(siteId, "p")} DESC, p.id DESC
       LIMIT ?`
    )
    .all(productId, ...categoryIds, categoryId, limit) as Record<
    string,
    unknown
  >[];

  return rows.map((row) => mapProductListRow(row, affixSettings));
}

export async function getFeaturedProducts(
  limit = 8
): Promise<ProductListItem[]> {
  "use cache";
  const siteId = await getCurrentSiteId();
  const affixSettings = getProductAffixSettings(siteId);
  cacheLife("hours");
  cacheTag("catalog", siteTag(siteId, "catalog"), siteTag(siteId, "settings"));

  const rows = db
    .prepare(
      `SELECT ${PRODUCT_LIST_COLUMNS}
       FROM products p
       WHERE p.active = 1 AND ${siteVisibleWhere(siteId, "p")}
         AND ${siteFeaturedExpr(siteId, "p")} = 1
       ORDER BY p.id DESC LIMIT ?`
    )
    .all(limit) as Record<string, unknown>[];

  if (rows.length > 0) {
    return rows.map((row) => mapProductListRow(row, affixSettings));
  }

  const fallback = db
    .prepare(
      `SELECT ${PRODUCT_LIST_COLUMNS}
       FROM products p
       WHERE p.active = 1 AND ${siteVisibleWhere(siteId, "p")}
       ORDER BY p.id DESC LIMIT ?`
    )
    .all(limit) as Record<string, unknown>[];
  return fallback.map((row) => mapProductListRow(row, affixSettings));
}

export async function getNewProducts(limit = 8): Promise<ProductListItem[]> {
  "use cache";
  const siteId = await getCurrentSiteId();
  const affixSettings = getProductAffixSettings(siteId);
  cacheLife("hours");
  cacheTag("catalog", siteTag(siteId, "catalog"), siteTag(siteId, "settings"));

  const rows = db
    .prepare(
      `SELECT ${PRODUCT_LIST_COLUMNS}
       FROM products p
       WHERE p.active = 1 AND ${siteVisibleWhere(siteId, "p")}
       ORDER BY p.id DESC LIMIT ?`
    )
    .all(limit) as Record<string, unknown>[];
  return rows.map((row) => mapProductListRow(row, affixSettings));
}

export async function getProductsByCategory(
  categoryIds: number[],
  limit: number
): Promise<ProductListItem[]> {
  "use cache";
  const siteId = await getCurrentSiteId();
  const affixSettings = getProductAffixSettings(siteId);
  cacheLife("hours");
  cacheTag("catalog", siteTag(siteId, "catalog"), siteTag(siteId, "settings"));

  if (categoryIds.length === 0) return [];
  const placeholders = categoryIds.map(() => "?").join(", ");
  const rows = db
    .prepare(
      `SELECT ${PRODUCT_LIST_COLUMNS}
       FROM products p
       WHERE p.active = 1 AND ${siteVisibleWhere(siteId, "p")}
         AND p.category_id IN (${placeholders})
       ORDER BY ${siteFeaturedExpr(siteId, "p")} DESC, p.id DESC LIMIT ?`
    )
    .all(...categoryIds, limit) as Record<string, unknown>[];
  return rows.map((row) => mapProductListRow(row, affixSettings));
}

export function querySearchProducts(
  siteId: number,
  query: string,
  options: { page?: number; pageSize?: number } = {}
): {
  items: ProductListItem[];
  total: number;
  page: number;
  pageSize: number;
} {
  const affixSettings = getProductAffixSettings(siteId);
  const page = normalizePage(options.page);
  const pageSize = normalizeProductPageSize(options.pageSize);

  const trimmed = normalizeSearchQuery(query);
  if (trimmed.length < 2) {
    return { items: [], total: 0, page, pageSize };
  }

  const patterns = toLikePatterns(trimmed);
  const searchParams = productSearchParams(patterns, affixSettings, true);
  const offset = (page - 1) * PAGE_SIZE;
  const where = productSearchWhere(siteId, patterns.length, true);

  const totalRow = db
    .prepare(
      `SELECT COUNT(*) AS total FROM products p WHERE ${where}`
    )
    .get(...searchParams) as { total: number };

  const rows = db
    .prepare(
      `SELECT ${PRODUCT_LIST_COLUMNS}
       FROM products p
       WHERE ${where}
       ORDER BY ${siteFeaturedExpr(siteId, "p")} DESC, p.id DESC
       LIMIT ? OFFSET ?`
    )
    .all(...searchParams, pageSize, offset) as Record<
    string,
    unknown
  >[];

  return {
    items: rows.map((row) => mapProductListRow(row, affixSettings)),
    total: totalRow.total,
    page,
    pageSize,
  };
}

export async function searchProducts(
  query: string,
  options: { page?: number; pageSize?: number } = {}
): Promise<{
  items: ProductListItem[];
  total: number;
  page: number;
  pageSize: number;
}> {
  "use cache";
  const siteId = await getCurrentSiteId();
  cacheLife("hours");
  cacheTag("catalog", siteTag(siteId, "catalog"), siteTag(siteId, "settings"));

  return querySearchProducts(siteId, query, options);
}

export async function searchTypeahead(
  query: string,
  siteId: number,
  options: { productLimit?: number } = {}
): Promise<SearchTypeaheadResult> {
  const trimmed = normalizeSearchQuery(query);
  if (trimmed.length < 2) {
    return { query: trimmed, products: [], productTotal: 0, categories: [] };
  }

  const affixSettings = getProductAffixSettings(siteId);
  const patterns = toLikePatterns(trimmed);
  const searchParams = productSearchParams(patterns, affixSettings);
  const where = productSearchWhere(siteId, patterns.length);
  const productLimit = Math.min(
    Math.max(Math.floor(options.productLimit ?? 8), 1),
    12
  );

  const totalRow = db
    .prepare(
      `SELECT COUNT(*) AS total FROM products p WHERE ${where}`
    )
    .get(...searchParams) as { total: number };

  const productRows = db
    .prepare(
      `SELECT ${SEARCH_PRODUCT_COLUMNS}
       FROM products p
       WHERE ${where}
       ORDER BY ${siteFeaturedExpr(siteId, "p")} DESC, p.id DESC
       LIMIT ?`
    )
    .all(...searchParams, productLimit) as Record<string, unknown>[];

  const overrideMap = getCategorySiteContentMap(siteId);
  const categoryRows = db
    .prepare(
      `SELECT c.id, c.name, c.slug, c.parent_id, parent.name AS parent_name
       FROM categories c
       LEFT JOIN categories parent ON parent.id = c.parent_id AND parent.active = 1
       WHERE c.active = 1
       ORDER BY (parent.id IS NULL) DESC, c.sort_order, c.name`
    )
    .all() as {
    id: number;
    name: string;
    slug: string;
    parent_id: number | null;
    parent_name: string | null;
  }[];

  const needles = toSearchTerms(trimmed);
  const categories: SearchCategoryItem[] = categoryRows
    .map((row) => {
      const override = overrideMap.get(row.id);
      const parentOverride = row.parent_id
        ? overrideMap.get(row.parent_id)
        : undefined;
      return {
        id: row.id,
        slug: row.slug,
        name: override?.name?.trim() || row.name,
        parent_name: parentOverride?.name?.trim() || row.parent_name,
      };
    })
    .filter((row) => {
      const haystack = foldTr(
        `${row.name} ${row.slug} ${row.parent_name ?? ""}`
      );
      return needles.every((needle) => haystack.includes(needle));
    });

  return {
    query: trimmed,
    products: productRows.map((row) =>
      mapSearchProductRow(row, affixSettings)
    ),
    productTotal: totalRow.total,
    categories,
  };
}

export async function getSliderItems(): Promise<SliderItem[]> {
  "use cache";
  const siteId = await getCurrentSiteId();
  cacheLife("hours");
  cacheTag("slider", siteTag(siteId, "slider"));

  return db
    .prepare(
      "SELECT * FROM slider WHERE site_id = ? AND active = 1 ORDER BY sort_order, id LIMIT 8"
    )
    .all(siteId) as SliderItem[];
}

export async function getSliderSettings(): Promise<SliderSettings> {
  "use cache";
  const siteId = await getCurrentSiteId();
  cacheLife("hours");
  cacheTag("slider", siteTag(siteId, "slider"));

  return readSliderSettings(siteId);
}

export function fetchHomeWidgets(
  siteId: number,
  options: { activeOnly?: boolean } = {}
): HomeWidgetWithBanners[] {
  const activeOnly = options.activeOnly ?? false;

  const rows = db
    .prepare(
      `SELECT * FROM home_widgets WHERE site_id = ?${
        activeOnly ? " AND active = 1" : ""
      }
       ORDER BY sort_order, id`
    )
    .all(siteId) as HomeWidgetRow[];

  if (rows.length === 0) return [];

  const ids = rows.map((row) => row.id);
  const placeholders = ids.map(() => "?").join(", ");
  const banners = db
    .prepare(
      `SELECT * FROM home_widget_banners
       WHERE widget_id IN (${placeholders})${activeOnly ? " AND active = 1" : ""}
       ORDER BY sort_order, id`
    )
    .all(...ids) as HomeWidgetBanner[];

  const grouped = new Map<number, HomeWidgetBanner[]>();
  for (const banner of banners) {
    const list = grouped.get(banner.widget_id);
    if (list) list.push(banner);
    else grouped.set(banner.widget_id, [banner]);
  }

  const widgets: HomeWidgetWithBanners[] = [];
  for (const row of rows) {
    if (!isHomeWidgetType(row.type)) continue;
    widgets.push({
      ...row,
      type: row.type,
      banner_layout: isBannerLayout(row.banner_layout)
        ? row.banner_layout
        : 1,
      aspect: isBannerAspect(row.aspect) ? row.aspect : "wide",
      banner_width: isBannerWidth(row.banner_width)
        ? row.banner_width
        : "container",
      item_limit: clampItemLimit(row.item_limit, 0, 0, 24),
      config: parseHomeWidgetConfig(row.config),
      banners: grouped.get(row.id) ?? [],
    });
  }

  return widgets;
}

export async function getHomeWidgets(): Promise<HomeWidgetWithBanners[]> {
  "use cache";
  const siteId = await getCurrentSiteId();
  cacheLife("hours");
  cacheTag("homepage", siteTag(siteId, "homepage"));

  return fetchHomeWidgets(siteId, { activeOnly: true });
}

export function fetchClientReferences(
  siteId: number,
  options: { activeOnly?: boolean } = {}
): ClientReference[] {
  const activeOnly = options.activeOnly ?? false;

  return db
    .prepare(
      `SELECT id, image_url, name, sort_order, active, created_at, updated_at
       FROM client_references
       WHERE site_id = ?${activeOnly ? " AND active = 1" : ""}
       ORDER BY sort_order, id`
    )
    .all(siteId) as ClientReference[];
}

export async function getClientReferences(): Promise<ClientReference[]> {
  "use cache";
  const siteId = await getCurrentSiteId();
  cacheLife("hours");
  cacheTag("references", siteTag(siteId, "references"));

  return fetchClientReferences(siteId, { activeOnly: true });
}

export async function getCollectionBySlug(
  slug: string
): Promise<Collection | null> {
  "use cache";
  const siteId = await getCurrentSiteId();
  cacheLife("hours");
  cacheTag(
    "collections",
    "catalog",
    siteTag(siteId, "collections"),
    siteTag(siteId, "catalog")
  );

  const row = db
    .prepare(
      "SELECT * FROM collections WHERE site_id = ? AND slug = ? AND active = 1"
    )
    .get(siteId, slug) as Collection | undefined;
  return row ?? null;
}

export function queryCollectionProductsBySlug(
  siteId: number,
  slug: string,
  options: { page?: number; pageSize?: number } = {}
): {
  collection: Collection;
  items: ProductListItem[];
  total: number;
  page: number;
  pageSize: number;
} | null {
  const affixSettings = getProductAffixSettings(siteId);
  const collection = db
    .prepare(
      "SELECT * FROM collections WHERE site_id = ? AND slug = ? AND active = 1"
    )
    .get(siteId, slug) as Collection | undefined;
  if (!collection) return null;

  const page = normalizePage(options.page);
  const pageSize = normalizeProductPageSize(options.pageSize);
  const offset = (page - 1) * pageSize;
  const membersCte = collectionMembersCte(
    collection.include_children === 1,
    siteId
  );
  const membersWhere = collectionMembersWhere(siteId);

  const totalRow = db
    .prepare(
      `${membersCte}
       SELECT COUNT(*) AS total ${membersWhere}`
    )
    .get(collection.id, collection.id, collection.id) as { total: number };

  const rows = db
    .prepare(
      `${membersCte}
       SELECT ${PRODUCT_LIST_COLUMNS} ${membersWhere}
       ${COLLECTION_MEMBERS_ORDER}
       LIMIT ? OFFSET ?`
    )
    .all(
      collection.id,
      collection.id,
      collection.id,
      pageSize,
      offset
    ) as Record<string, unknown>[];

  return {
    collection,
    items: rows.map((row) => mapProductListRow(row, affixSettings)),
    total: totalRow.total,
    page,
    pageSize,
  };
}

export async function getCollectionProductsBySlug(
  slug: string,
  options: { page?: number; pageSize?: number } = {}
): Promise<{
  collection: Collection;
  items: ProductListItem[];
  total: number;
  page: number;
  pageSize: number;
} | null> {
  "use cache";
  const siteId = await getCurrentSiteId();
  cacheLife("hours");
  cacheTag(
    "collections",
    "catalog",
    siteTag(siteId, "collections"),
    siteTag(siteId, "catalog"),
    siteTag(siteId, "settings")
  );

  return queryCollectionProductsBySlug(siteId, slug, options);
}

export async function getCollectionWidgetProducts(
  collectionId: number,
  limit: number
): Promise<{ collection: Collection; items: ProductListItem[] } | null> {
  "use cache";
  const siteId = await getCurrentSiteId();
  const affixSettings = getProductAffixSettings(siteId);
  cacheLife("hours");
  cacheTag(
    "collections",
    "catalog",
    siteTag(siteId, "collections"),
    siteTag(siteId, "catalog"),
    siteTag(siteId, "settings")
  );

  const collection = db
    .prepare(
      "SELECT * FROM collections WHERE site_id = ? AND id = ? AND active = 1"
    )
    .get(siteId, collectionId) as Collection | undefined;
  if (!collection) return null;

  const safeLimit = Math.max(1, Math.min(48, Math.trunc(limit) || 20));
  const rows = db
    .prepare(
      `${collectionMembersCte(collection.include_children === 1, siteId)}
       SELECT ${PRODUCT_LIST_COLUMNS} ${collectionMembersWhere(siteId)}
       ${COLLECTION_MEMBERS_ORDER}
       LIMIT ?`
    )
    .all(
      collection.id,
      collection.id,
      collection.id,
      safeLimit
    ) as Record<string, unknown>[];

  return {
    collection,
    items: rows.map((row) => mapProductListRow(row, affixSettings)),
  };
}

export function fetchCollections(siteId: number): CollectionSummary[] {
  return db
    .prepare(
      `SELECT c.*,
        (SELECT COUNT(*) FROM collection_products cp
          WHERE cp.collection_id = c.id) AS manual_count,
        (SELECT COUNT(*) FROM collection_categories cc
          WHERE cc.collection_id = c.id) AS category_count
       FROM collections c
       WHERE c.site_id = ?
       ORDER BY c.name COLLATE NOCASE`
    )
    .all(siteId) as CollectionSummary[];
}

export function fetchCollectionOptions(siteId: number): Collection[] {
  return db
    .prepare(
      "SELECT * FROM collections WHERE site_id = ? ORDER BY active DESC, name COLLATE NOCASE"
    )
    .all(siteId) as Collection[];
}

export function fetchCollectionEditorData(
  siteId: number,
  collectionId: number
): {
  collection: Collection;
  products: CollectionProductOption[];
  categoryIds: number[];
} | null {
  const collection = db
    .prepare("SELECT * FROM collections WHERE site_id = ? AND id = ?")
    .get(siteId, collectionId) as Collection | undefined;
  if (!collection) return null;

  const products = db
    .prepare(
      `SELECT p.id, p.code, p.name, p.slug
       FROM collection_products cp
       JOIN products p ON p.id = cp.product_id
       WHERE cp.collection_id = ? AND p.deleted_at IS NULL
       ORDER BY cp.sort_order, p.id`
    )
    .all(collectionId) as CollectionProductOption[];

  const categories = db
    .prepare(
      "SELECT category_id FROM collection_categories WHERE collection_id = ? ORDER BY category_id"
    )
    .all(collectionId) as { category_id: number }[];

  return {
    collection,
    products,
    categoryIds: categories.map((row) => row.category_id),
  };
}

export function fetchAdminCategoryOptions(): CategoryOption[] {
  return db
    .prepare(
      `SELECT id, name, parent_id, active, sort_order
       FROM categories
       ORDER BY sort_order, name COLLATE NOCASE`
    )
    .all() as CategoryOption[];
}

export function fetchAdminProductOptions(): ProductOption[] {
  return db
    .prepare(
      `SELECT id, code, name
       FROM products
       WHERE deleted_at IS NULL
       ORDER BY name COLLATE NOCASE`
    )
    .all() as ProductOption[];
}

export async function getCategoryCardImage(
  categoryIds: number[]
): Promise<string | null> {
  "use cache";
  const siteId = await getCurrentSiteId();
  cacheLife("hours");
  cacheTag("catalog", siteTag(siteId, "catalog"));

  if (categoryIds.length === 0) return null;
  const placeholders = categoryIds.map(() => "?").join(", ");

  const productRow = db
    .prepare(
      `SELECT p.images, p.primary_image FROM products p
       WHERE p.active = 1 AND ${siteVisibleWhere(siteId, "p")}
         AND p.category_id IN (${placeholders})
         AND (
           (p.primary_image IS NOT NULL AND TRIM(p.primary_image) <> '')
           OR (p.images IS NOT NULL AND p.images <> '[]')
         )
       ORDER BY ${siteFeaturedExpr(siteId, "p")} DESC, p.id DESC LIMIT 1`
    )
    .get(...categoryIds) as
    | { images: string; primary_image: string | null }
    | undefined;
  const productImage =
    productRow?.primary_image?.trim() || firstImage(productRow?.images);
  if (productImage) return productImage;

  const row = db
    .prepare(
      `SELECT v.images FROM variants v
       JOIN products p ON p.id = v.product_id
       WHERE p.active = 1 AND ${siteVisibleWhere(siteId, "p")}
         AND v.active = 1 AND v.is_hidden = 0
         AND v.images <> '[]'
         AND p.category_id IN (${placeholders})
       ORDER BY ${siteFeaturedExpr(siteId, "p")} DESC, p.id DESC LIMIT 1`
    )
    .get(...categoryIds) as { images: string } | undefined;

  return firstImage(row?.images);
}
