import type Database from "better-sqlite3";

const MIGRATION_VERSION = 14;

const SITE_SETTING_KEYS = [
  "logo_url",
  "header_catalog",
  "google_tag_id",
  "whatsapp_number",
  "whatsapp_welcome_message",
  "whatsapp_title",
  "whatsapp_enabled",
  "quote_phone",
  "quote_email",
  "contact_address",
  "mail_settings",
] as const;

type Db = Database.Database;

function tableColumns(db: Db, table: string): string[] {
  return (
    db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]
  ).map((column) => column.name);
}

function hasColumn(db: Db, table: string, column: string): boolean {
  return tableColumns(db, table).includes(column);
}

function addSiteColumn(db: Db, table: string): void {
  if (hasColumn(db, table, "site_id")) return;
  db.exec(`ALTER TABLE ${table} ADD COLUMN site_id INTEGER NOT NULL DEFAULT 1`);
}

function rebuildPages(db: Db): void {
  if (hasColumn(db, "pages", "site_id")) return;

  db.exec(`
    CREATE TABLE pages_new (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      site_id INTEGER NOT NULL DEFAULT 1 REFERENCES sites(id),
      slug TEXT NOT NULL,
      title TEXT NOT NULL,
      content TEXT NOT NULL DEFAULT '',
      meta_title TEXT,
      meta_description TEXT,
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(site_id, slug)
    );
    INSERT INTO pages_new
      (id, site_id, slug, title, content, meta_title, meta_description, active, created_at, updated_at)
    SELECT id, 1, slug, title, content, meta_title, meta_description, active, created_at, updated_at
    FROM pages;
    DROP TABLE pages;
    ALTER TABLE pages_new RENAME TO pages;
  `);
}

function rebuildCollections(db: Db): void {
  if (hasColumn(db, "collections", "site_id")) return;

  db.exec(`
    CREATE TABLE collections_new (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      site_id INTEGER NOT NULL DEFAULT 1 REFERENCES sites(id),
      name TEXT NOT NULL,
      slug TEXT NOT NULL,
      description TEXT,
      active INTEGER NOT NULL DEFAULT 1,
      include_children INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(site_id, slug)
    );
    INSERT INTO collections_new
      (id, site_id, name, slug, description, active, include_children, created_at, updated_at)
    SELECT id, 1, name, slug, description, active, include_children, created_at, updated_at
    FROM collections;
    DROP TABLE collections;
    ALTER TABLE collections_new RENAME TO collections;
  `);
}

function createBaseTables(db: Db): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS sites (
      id INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS site_settings (
      site_id INTEGER NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
      key TEXT NOT NULL,
      value TEXT NOT NULL,
      PRIMARY KEY (site_id, key)
    );
  `);

  const insertSite = db.prepare(
    `INSERT OR IGNORE INTO sites (id, name, slug, active) VALUES (?, ?, ?, 1)`
  );
  insertSite.run(1, "Kurumsal Promo", "1");
  insertSite.run(2, "Kurumsal Promo 2", "2");
}

function createProductSiteDescriptions(db: Db): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS product_site_descriptions (
      site_id INTEGER NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      description TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (site_id, product_id)
    );
  `);
}

function createProductSiteSeo(db: Db): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS product_site_seo (
      site_id INTEGER NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      meta_title TEXT,
      meta_description TEXT,
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (site_id, product_id)
    );
  `);
}

function createCategorySiteContent(db: Db): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS category_site_content (
      site_id INTEGER NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
      category_id INTEGER NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
      name TEXT,
      description TEXT,
      image_url TEXT,
      meta_title TEXT,
      meta_description TEXT,
      show_on_home INTEGER,
      sort_order INTEGER,
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (site_id, category_id)
    );
    CREATE INDEX IF NOT EXISTS idx_category_site_content_category
    ON category_site_content(category_id);
  `);
}

function createProductSiteVisibility(db: Db): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS product_site_visibility (
      site_id INTEGER NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      is_hidden INTEGER,
      is_featured INTEGER,
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (site_id, product_id)
    );
    CREATE INDEX IF NOT EXISTS idx_product_site_visibility_product
    ON product_site_visibility(product_id);
  `);
}

function addCollectionMeta(db: Db): void {
  if (!hasColumn(db, "collections", "meta_title")) {
    db.exec("ALTER TABLE collections ADD COLUMN meta_title TEXT");
  }
  if (!hasColumn(db, "collections", "meta_description")) {
    db.exec("ALTER TABLE collections ADD COLUMN meta_description TEXT");
  }
}

function repairNestedWidgetCollections(db: Db): void {
  const siteOne = db
    .prepare("SELECT id, slug FROM collections WHERE site_id = 1")
    .all() as { id: number; slug: string }[];
  const siteTwo = db
    .prepare("SELECT id, slug FROM collections WHERE site_id = 2")
    .all() as { id: number; slug: string }[];
  if (siteOne.length === 0 || siteTwo.length === 0) return;

  const bySlug = new Map(siteTwo.map((row) => [row.slug, row.id]));
  const remap = new Map<number, number>();
  for (const row of siteOne) {
    const target = bySlug.get(row.slug);
    if (target !== undefined) remap.set(row.id, target);
  }
  if (remap.size === 0) return;

  const belongsToSiteTwo = db.prepare(
    "SELECT 1 AS found FROM collections WHERE id = ? AND site_id = 2"
  );
  const widgets = db
    .prepare(
      "SELECT id, config FROM home_widgets WHERE site_id = 2 AND type = 'collection'"
    )
    .all() as { id: number; config: string }[];
  const update = db.prepare("UPDATE home_widgets SET config = ? WHERE id = ?");

  for (const widget of widgets) {
    let config: Record<string, unknown>;
    try {
      config = JSON.parse(widget.config) as Record<string, unknown>;
    } catch {
      continue;
    }
    const collection = config.collection;
    if (!collection || typeof collection !== "object") continue;

    const section = collection as Record<string, unknown>;
    const currentId = Number(section.collectionId);
    if (!Number.isInteger(currentId) || belongsToSiteTwo.get(currentId)) {
      continue;
    }
    const target = remap.get(currentId);
    if (target === undefined) continue;

    section.collectionId = target;
    update.run(JSON.stringify(config), widget.id);
  }
}

function migrateSettings(db: Db): void {
  const insert = db.prepare(
    `INSERT OR IGNORE INTO site_settings (site_id, key, value) VALUES (?, ?, ?)`
  );
  const getGlobal = db.prepare("SELECT value FROM settings WHERE key = ?");

  for (const key of SITE_SETTING_KEYS) {
    const row = getGlobal.get(key) as { value: string } | undefined;
    if (row) insert.run(1, key, row.value);
  }

  const seeded = db
    .prepare("SELECT value FROM settings WHERE key = ?")
    .get("home_widgets_seeded") as { value: string } | undefined;
  if (seeded) insert.run(1, "home_widgets_seeded", seeded.value);

  const recentlySeeded = db
    .prepare("SELECT value FROM settings WHERE key = ?")
    .get("recently_viewed_widget_seeded") as { value: string } | undefined;
  if (recentlySeeded) {
    insert.run(1, "recently_viewed_widget_seeded", recentlySeeded.value);
  }

  insert.run(1, "theme_preset", "1");
  insert.run(2, "site_name", "Kurumsal Promo 2");
  insert.run(2, "seo_title", "Kurumsal Promo 2 | Kurumsal Promosyon Ürünleri");
  insert.run(2, "theme_preset", "2");
}

function setSiteSetting(db: Db, siteId: number, key: string, value: string) {
  db.prepare(
    `INSERT INTO site_settings (site_id, key, value) VALUES (?, ?, ?)
     ON CONFLICT(site_id, key) DO UPDATE SET value = excluded.value`
  ).run(siteId, key, value);
}

function cloneSettings(db: Db): void {
  const { total } = db
    .prepare("SELECT COUNT(*) AS total FROM site_settings WHERE site_id = 2")
    .get() as { total: number };
  if (total > 0) return;

  db.exec(`
    INSERT INTO site_settings (site_id, key, value)
    SELECT 2, key, value FROM site_settings WHERE site_id = 1
  `);
  setSiteSetting(db, 2, "site_name", "Kurumsal Promo 2");
  setSiteSetting(db, 2, "seo_title", "Kurumsal Promo 2 | Kurumsal Promosyon Ürünleri");
  setSiteSetting(db, 2, "theme_preset", "2");
}

function clonePages(db: Db): Map<number, number> {
  const map = new Map<number, number>();
  const { total } = db
    .prepare("SELECT COUNT(*) AS total FROM pages WHERE site_id = 2")
    .get() as { total: number };
  if (total > 0) return map;

  const pages = db
    .prepare("SELECT * FROM pages WHERE site_id = 1 ORDER BY id")
    .all() as Record<string, unknown>[];
  const insert = db.prepare(
    `INSERT INTO pages
       (site_id, slug, title, content, meta_title, meta_description, active, created_at, updated_at)
     VALUES (2, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  for (const page of pages) {
    const result = insert.run(
      page.slug,
      page.title,
      page.content,
      page.meta_title,
      page.meta_description,
      page.active,
      page.created_at,
      page.updated_at
    );
    map.set(Number(page.id), Number(result.lastInsertRowid));
  }
  return map;
}

function cloneMenu(db: Db, pageMap: Map<number, number>): void {
  const { total } = db
    .prepare("SELECT COUNT(*) AS total FROM menu_items WHERE site_id = 2")
    .get() as { total: number };
  if (total > 0) return;

  const rows = db
    .prepare("SELECT * FROM menu_items WHERE site_id = 1 ORDER BY id")
    .all() as Record<string, unknown>[];
  const insert = db.prepare(
    `INSERT INTO menu_items
       (site_id, label, type, href, page_id, open_in_new_tab, sort_order, active)
     VALUES (2, ?, ?, ?, ?, ?, ?, ?)`
  );

  for (const row of rows) {
    const oldPageId = row.page_id === null ? null : Number(row.page_id);
    insert.run(
      row.label,
      row.type,
      row.href,
      oldPageId === null ? null : (pageMap.get(oldPageId) ?? null),
      row.open_in_new_tab,
      row.sort_order,
      row.active
    );
  }
}

function cloneSlider(db: Db): void {
  const { total } = db
    .prepare("SELECT COUNT(*) AS total FROM slider WHERE site_id = 2")
    .get() as { total: number };
  if (total > 0) return;

  db.exec(`
    INSERT INTO slider (site_id, image_url, title, subtitle, link, sort_order, active)
    SELECT 2, image_url, title, subtitle, link, sort_order, active
    FROM slider WHERE site_id = 1 ORDER BY id
  `);
}

function cloneCollections(db: Db): Map<number, number> {
  const map = new Map<number, number>();
  const { total } = db
    .prepare("SELECT COUNT(*) AS total FROM collections WHERE site_id = 2")
    .get() as { total: number };
  if (total > 0) return map;

  const rows = db
    .prepare("SELECT * FROM collections WHERE site_id = 1 ORDER BY id")
    .all() as Record<string, unknown>[];
  const insert = db.prepare(
    `INSERT INTO collections
       (site_id, name, slug, description, active, include_children, created_at, updated_at)
     VALUES (2, ?, ?, ?, ?, ?, ?, ?)`
  );
  const insertProduct = db.prepare(
    "INSERT OR IGNORE INTO collection_products (collection_id, product_id, sort_order) VALUES (?, ?, ?)"
  );
  const insertCategory = db.prepare(
    "INSERT OR IGNORE INTO collection_categories (collection_id, category_id) VALUES (?, ?)"
  );
  const products = db.prepare(
    "SELECT product_id, sort_order FROM collection_products WHERE collection_id = ?"
  );
  const categories = db.prepare(
    "SELECT category_id FROM collection_categories WHERE collection_id = ?"
  );

  for (const row of rows) {
    const result = insert.run(
      row.name,
      row.slug,
      row.description,
      row.active,
      row.include_children,
      row.created_at,
      row.updated_at
    );
    const newId = Number(result.lastInsertRowid);
    map.set(Number(row.id), newId);

    for (const product of products.all(row.id) as {
      product_id: number;
      sort_order: number;
    }[]) {
      insertProduct.run(newId, product.product_id, product.sort_order);
    }
    for (const category of categories.all(row.id) as { category_id: number }[]) {
      insertCategory.run(newId, category.category_id);
    }
  }
  return map;
}

function mapWidgetConfig(
  raw: string,
  collectionMap: Map<number, number>
): string {
  try {
    const config = JSON.parse(raw) as Record<string, unknown>;
    const collection = config.collection;
    const section =
      collection && typeof collection === "object"
        ? (collection as Record<string, unknown>)
        : config;
    const collectionId = Number(section.collectionId);
    if (Number.isInteger(collectionId) && collectionMap.has(collectionId)) {
      section.collectionId = collectionMap.get(collectionId);
    }
    return JSON.stringify(config);
  } catch {
    return raw;
  }
}

function cloneHomeWidgets(db: Db, collectionMap: Map<number, number>): boolean {
  const { total } = db
    .prepare("SELECT COUNT(*) AS total FROM home_widgets WHERE site_id = 2")
    .get() as { total: number };
  if (total > 0) return true;

  const rows = db
    .prepare("SELECT * FROM home_widgets WHERE site_id = 1 ORDER BY id")
    .all() as Record<string, unknown>[];
  if (rows.length === 0) return false;

  const insert = db.prepare(
    `INSERT INTO home_widgets
       (site_id, type, eyebrow, title, subtitle, link, link_label, banner_layout,
        aspect, banner_width, item_limit, config, sort_order, active, created_at, updated_at)
     VALUES (2, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const insertBanner = db.prepare(
    `INSERT INTO home_widget_banners
       (widget_id, image_url, alt_text, link, open_in_new_tab, sort_order, active)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  );
  const banners = db.prepare(
    "SELECT * FROM home_widget_banners WHERE widget_id = ? ORDER BY id"
  );

  for (const row of rows) {
    const result = insert.run(
      row.type,
      row.eyebrow,
      row.title,
      row.subtitle,
      row.link,
      row.link_label,
      row.banner_layout,
      row.aspect,
      row.banner_width,
      row.item_limit,
      mapWidgetConfig(String(row.config ?? "{}"), collectionMap),
      row.sort_order,
      row.active,
      row.created_at,
      row.updated_at
    );
    const newId = Number(result.lastInsertRowid);
    for (const banner of banners.all(row.id) as Record<string, unknown>[]) {
      insertBanner.run(
        newId,
        banner.image_url,
        banner.alt_text,
        banner.link,
        banner.open_in_new_tab,
        banner.sort_order,
        banner.active
      );
    }
  }
  return true;
}

function cloneSiteContent(db: Db): void {
  const pageMap = clonePages(db);
  cloneMenu(db, pageMap);
  cloneSlider(db);
  const collectionMap = cloneCollections(db);
  const widgetsCloned = cloneHomeWidgets(db, collectionMap);

  if (widgetsCloned) {
    setSiteSetting(db, 2, "home_widgets_seeded", "1");
    setSiteSetting(db, 2, "recently_viewed_widget_seeded", "1");
  }
}

function addGroupColumn(db: Db): void {
  if (hasColumn(db, "menu_items", "group_id")) return;

  db.exec(`
    CREATE TABLE IF NOT EXISTS menu_groups (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      site_id INTEGER NOT NULL DEFAULT 1 REFERENCES sites(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_menu_groups_site
    ON menu_groups(site_id, sort_order, id);
    ALTER TABLE menu_items ADD COLUMN group_id
      INTEGER REFERENCES menu_groups(id) ON DELETE CASCADE;
  `);
}

function createDiscountTables(db: Db): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS discount_rules (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      category_id INTEGER REFERENCES categories(id) ON DELETE RESTRICT,
      percent REAL NOT NULL CHECK (percent > 0 AND percent <= 100),
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_discount_rules_category
    ON discount_rules(category_id);

    CREATE TABLE IF NOT EXISTS price_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      variant_id INTEGER REFERENCES variants(id) ON DELETE SET NULL,
      product_id INTEGER NOT NULL,
      old_price REAL,
      new_price REAL,
      action TEXT NOT NULL,
      rule_id INTEGER,
      percent REAL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_price_history_variant
    ON price_history(variant_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_price_history_created
    ON price_history(created_at);
  `);
  if (!hasColumn(db, "variants", "base_price")) {
    db.exec("ALTER TABLE variants ADD COLUMN base_price REAL");
  }
  if (!hasColumn(db, "variants", "discount_rule_id")) {
    db.exec("ALTER TABLE variants ADD COLUMN discount_rule_id INTEGER");
  }
}

function createDiscountExclusionTable(db: Db): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS discount_rule_exclusions (
      rule_id INTEGER NOT NULL REFERENCES discount_rules(id) ON DELETE CASCADE,
      category_id INTEGER NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
      PRIMARY KEY (rule_id, category_id)
    );
  `);
}

function createProfitTables(db: Db): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS profit_rules (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      category_id INTEGER REFERENCES categories(id) ON DELETE RESTRICT,
      percent REAL NOT NULL CHECK (percent > 0),
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_profit_rules_category
    ON profit_rules(category_id);

    CREATE TABLE IF NOT EXISTS profit_rule_exclusions (
      rule_id INTEGER NOT NULL REFERENCES profit_rules(id) ON DELETE CASCADE,
      category_id INTEGER NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
      PRIMARY KEY (rule_id, category_id)
    );
  `);
  if (!hasColumn(db, "variants", "source_price")) {
    db.exec("ALTER TABLE variants ADD COLUMN source_price REAL");
  }
  if (!hasColumn(db, "variants", "profit_rule_id")) {
    db.exec("ALTER TABLE variants ADD COLUMN profit_rule_id INTEGER");
  }
  db.exec(`
    UPDATE variants SET source_price = base_price
    WHERE source_price IS NULL AND base_price IS NOT NULL
  `);
}

function createMinQuantityTables(db: Db): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS min_quantity_rules (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER REFERENCES products(id) ON DELETE CASCADE,
      category_id INTEGER REFERENCES categories(id) ON DELETE CASCADE,
      price_above REAL,
      price_below REAL,
      min_quantity INTEGER NOT NULL CHECK (min_quantity > 0),
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      CHECK (
        (product_id IS NOT NULL AND category_id IS NULL AND price_above IS NULL AND price_below IS NULL)
        OR (product_id IS NULL AND category_id IS NOT NULL AND price_above IS NULL AND price_below IS NULL)
        OR (product_id IS NULL AND category_id IS NULL AND (price_above IS NOT NULL OR price_below IS NOT NULL))
      )
    );
    CREATE INDEX IF NOT EXISTS idx_min_quantity_rules_product
    ON min_quantity_rules(product_id);
    CREATE INDEX IF NOT EXISTS idx_min_quantity_rules_category
    ON min_quantity_rules(category_id);
  `);
}

function createCatalogTables(db: Db): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS catalogs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      site_id INTEGER NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
      uuid TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'draft',
      config_json TEXT NOT NULL DEFAULT '{}',
      scope_summary TEXT NOT NULL DEFAULT '',
      version INTEGER NOT NULL DEFAULT 0,
      file_size INTEGER,
      access_policy TEXT NOT NULL DEFAULT 'public',
      token_hash TEXT,
      token_expires_at TEXT,
      last_error TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_catalogs_site ON catalogs(site_id, updated_at);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_catalogs_uuid ON catalogs(uuid);

    CREATE TABLE IF NOT EXISTS product_notes (
      site_id INTEGER NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      note TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (site_id, product_id)
    );
  `);
}

function createShippingTables(db: Db): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS shipping_companies (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      site_id INTEGER NOT NULL DEFAULT 1,
      name TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(site_id, name)
    );
    CREATE INDEX IF NOT EXISTS idx_shipping_companies_site
    ON shipping_companies(site_id, name);
  `);
  if (!hasColumn(db, "orders", "carrier_id")) {
    db.exec("ALTER TABLE orders ADD COLUMN carrier_id INTEGER");
  }
  if (!hasColumn(db, "orders", "tracking_no")) {
    db.exec("ALTER TABLE orders ADD COLUMN tracking_no TEXT");
  }
  if (!hasColumn(db, "orders", "tracking_url")) {
    db.exec("ALTER TABLE orders ADD COLUMN tracking_url TEXT");
  }
}

function addSliderEffectColumn(db: Db): void {
  if (hasColumn(db, "slider", "effect")) return;
  db.exec(
    "ALTER TABLE slider ADD COLUMN effect TEXT NOT NULL DEFAULT 'zoom-in'"
  );
}

function addSliderOverlayColumn(db: Db): void {
  if (hasColumn(db, "slider", "overlay")) return;
  db.exec(
    "ALTER TABLE slider ADD COLUMN overlay TEXT NOT NULL DEFAULT 'none'"
  );
}

function addProductPrimaryImageColumn(db: Db): void {
  if (hasColumn(db, "products", "primary_image")) return;
  db.exec("ALTER TABLE products ADD COLUMN primary_image TEXT");
}

function createIndexes(db: Db): void {
  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_pages_site ON pages(site_id, slug);
    CREATE INDEX IF NOT EXISTS idx_collections_site ON collections(site_id, active);
    CREATE INDEX IF NOT EXISTS idx_menu_items_site ON menu_items(site_id, sort_order, id);
    CREATE INDEX IF NOT EXISTS idx_slider_site ON slider(site_id, sort_order, id);
    CREATE INDEX IF NOT EXISTS idx_home_widgets_site ON home_widgets(site_id, sort_order, id);
    CREATE INDEX IF NOT EXISTS idx_orders_site ON orders(site_id, created_at);
  `);

  const idempotencyIndex = db
    .prepare(
      "SELECT sql FROM sqlite_master WHERE type = 'index' AND name = 'idx_orders_user_idempotency'"
    )
    .get() as { sql: string | null } | undefined;
  if (idempotencyIndex && !idempotencyIndex.sql?.includes("site_id")) {
    db.exec("DROP INDEX idx_orders_user_idempotency");
  }
  db.exec(`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_user_idempotency
    ON orders(site_id, user_id, idempotency_key)
    WHERE idempotency_key IS NOT NULL;
  `);
}

export function runMigrations(db: Db): void {
  const current = db.pragma("user_version", { simple: true }) as number;
  if (current >= MIGRATION_VERSION) return;

  db.pragma("foreign_keys = OFF");
  try {
    db.exec("BEGIN IMMEDIATE");

    const version = db.pragma("user_version", { simple: true }) as number;
    if (version < 1) {
      createBaseTables(db);
      rebuildPages(db);
      rebuildCollections(db);
      addSiteColumn(db, "menu_items");
      addSiteColumn(db, "slider");
      addSiteColumn(db, "home_widgets");
      addSiteColumn(db, "orders");
      migrateSettings(db);
      cloneSettings(db);
      cloneSiteContent(db);
      createIndexes(db);
    }
    if (version < 2) {
      createProductSiteDescriptions(db);
    }
    if (version < 3) {
      createProductSiteSeo(db);
    }
    if (version < 4) {
      createCategorySiteContent(db);
      createProductSiteVisibility(db);
      addCollectionMeta(db);
      repairNestedWidgetCollections(db);
    }
    if (version < 5) {
      addGroupColumn(db);
    }
    if (version < 6) {
      createDiscountTables(db);
    }
    if (version < 7) {
      createShippingTables(db);
    }
    if (version < 8) {
      createDiscountExclusionTable(db);
    }
    if (version < 9) {
      createProfitTables(db);
    }
    if (version < 10) {
      createMinQuantityTables(db);
    }
    if (version < 11) {
      createCatalogTables(db);
    }
    if (version < 12) {
      addSliderEffectColumn(db);
    }
    if (version < 13) {
      addSliderOverlayColumn(db);
    }
    if (version < 14) {
      addProductPrimaryImageColumn(db);
    }
    db.pragma(`user_version = ${MIGRATION_VERSION}`);

    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  } finally {
    db.pragma("foreign_keys = ON");
  }

  const violations = db.pragma("foreign_key_check") as unknown[];
  if (violations.length > 0) {
    throw new Error(
      `Site migration foreign key check failed: ${JSON.stringify(violations)}`
    );
  }
}
