import { createHash, randomUUID, timingSafeEqual } from "node:crypto";
import { db } from "./db";
import { normalizeCatalogConfig, type CatalogConfig } from "./catalog-types";

export type CatalogStatus = "draft" | "generating" | "ready" | "error";

export type CatalogAccessPolicy = "public" | "token";

export type CatalogRow = {
  id: number;
  site_id: number;
  uuid: string;
  title: string;
  status: CatalogStatus;
  config_json: string;
  scope_summary: string;
  version: number;
  file_size: number | null;
  access_policy: CatalogAccessPolicy;
  token_hash: string | null;
  token_expires_at: string | null;
  last_error: string | null;
  created_at: string;
  updated_at: string;
};

export type CatalogListItem = Omit<CatalogRow, "config_json"> & {
  config: CatalogConfig;
};

const CATALOG_COLUMNS = `
  id, site_id, uuid, title, status, config_json, scope_summary, version,
  file_size, access_policy, token_hash, token_expires_at, last_error,
  created_at, updated_at
`;

function parseConfig(configJson: string): CatalogConfig {
  try {
    return normalizeCatalogConfig(JSON.parse(configJson));
  } catch {
    return normalizeCatalogConfig({});
  }
}

function mapListRow(row: Omit<CatalogRow, "config_json"> & { config_json: string }): CatalogListItem {
  const { config_json, ...rest } = row;
  return { ...rest, config: parseConfig(config_json) };
}

export function listCatalogs(siteId: number): CatalogListItem[] {
  const rows = db
    .prepare(
      `SELECT ${CATALOG_COLUMNS} FROM catalogs
       WHERE site_id = ? ORDER BY id DESC`
    )
    .all(siteId) as (Omit<CatalogRow, "config_json"> & { config_json: string })[];
  return rows.map(mapListRow);
}

export function getCatalogRow(siteId: number, id: number): CatalogRow | null {
  const row = db
    .prepare(`SELECT ${CATALOG_COLUMNS} FROM catalogs WHERE site_id = ? AND id = ?`)
    .get(siteId, id) as CatalogRow | undefined;
  return row ?? null;
}

export function getCatalogByUuid(uuid: string): CatalogRow | null {
  const row = db
    .prepare(`SELECT ${CATALOG_COLUMNS} FROM catalogs WHERE uuid = ?`)
    .get(uuid) as CatalogRow | undefined;
  return row ?? null;
}

export function getCatalogConfig(siteId: number, id: number): CatalogConfig | null {
  const row = getCatalogRow(siteId, id);
  return row ? parseConfig(row.config_json) : null;
}

export function createCatalog(
  siteId: number,
  title: string,
  config: CatalogConfig
): number {
  const uuid = randomUUID();
  const result = db
    .prepare(
      `INSERT INTO catalogs (site_id, uuid, title, status, config_json)
       VALUES (?, ?, ?, 'draft', ?)`
    )
    .run(siteId, uuid, title, JSON.stringify(config));
  return Number(result.lastInsertRowid);
}

export function saveCatalogDraft(
  siteId: number,
  id: number,
  title: string,
  config: CatalogConfig
): void {
  db.prepare(
    `UPDATE catalogs
     SET title = ?, config_json = ?, updated_at = datetime('now')
     WHERE site_id = ? AND id = ?`
  ).run(title, JSON.stringify(config), siteId, id);
}

export function setCatalogGenerating(siteId: number, id: number): void {
  db.prepare(
    `UPDATE catalogs
     SET status = 'generating', last_error = NULL, updated_at = datetime('now')
     WHERE site_id = ? AND id = ?`
  ).run(siteId, id);
}

export function setCatalogReady(
  siteId: number,
  id: number,
  fileSize: number,
  scopeSummary: string
): void {
  db.prepare(
    `UPDATE catalogs
     SET status = 'ready', version = version + 1, file_size = ?,
         scope_summary = ?, last_error = NULL, updated_at = datetime('now')
     WHERE site_id = ? AND id = ?`
  ).run(fileSize, scopeSummary, siteId, id);
}

export function setCatalogError(siteId: number, id: number, error: string): void {
  db.prepare(
    `UPDATE catalogs
     SET status = 'error', last_error = ?, updated_at = datetime('now')
     WHERE site_id = ? AND id = ?`
  ).run(error.slice(0, 2000), siteId, id);
}

export function deleteCatalogRow(siteId: number, id: number): void {
  db.prepare("DELETE FROM catalogs WHERE site_id = ? AND id = ?").run(siteId, id);
}

export type AccessPolicyUpdate = {
  policy: CatalogAccessPolicy;
  tokenHash: string | null;
  tokenExpiresAt: string | null;
};

export function setCatalogAccessPolicy(
  siteId: number,
  id: number,
  update: AccessPolicyUpdate
): void {
  db.prepare(
    `UPDATE catalogs
     SET access_policy = ?, token_hash = ?, token_expires_at = ?,
         updated_at = datetime('now')
     WHERE site_id = ? AND id = ?`
  ).run(update.policy, update.tokenHash, update.tokenExpiresAt, siteId, id);
}

export function hashCatalogToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function verifyCatalogToken(row: Pick<CatalogRow, "token_hash" | "token_expires_at">, token: string | null): boolean {
  if (!token || !row.token_hash) return false;
  const expected = Buffer.from(row.token_hash, "hex");
  const actual = createHash("sha256").update(token).digest();
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
    return false;
  }
  if (row.token_expires_at) {
    const expiresAt = new Date(
      row.token_expires_at.includes("T")
        ? row.token_expires_at
        : `${row.token_expires_at.replace(" ", "T")}Z`
    );
    if (Number.isNaN(expiresAt.getTime()) || expiresAt.getTime() <= Date.now()) {
      return false;
    }
  }
  return true;
}

export function newCatalogToken(): string {
  return randomUUID().replace(/-/g, "") + randomUUID().replace(/-/g, "");
}

export function getProductNote(siteId: number, productId: number): string {
  const row = db
    .prepare(
      "SELECT note FROM product_notes WHERE site_id = ? AND product_id = ?"
    )
    .get(siteId, productId) as { note: string } | undefined;
  return row?.note?.trim() ?? "";
}

export function getProductNotes(siteId: number, productIds: number[]): Map<number, string> {
  const result = new Map<number, string>();
  if (productIds.length === 0) return result;
  const placeholders = productIds.map(() => "?").join(", ");
  const rows = db
    .prepare(
      `SELECT product_id, note FROM product_notes
       WHERE site_id = ? AND product_id IN (${placeholders})`
    )
    .all(siteId, ...productIds) as { product_id: number; note: string }[];
  for (const row of rows) {
    const note = row.note?.trim();
    if (note) result.set(row.product_id, note);
  }
  return result;
}

export function upsertProductNote(siteId: number, productId: number, note: string): void {
  const trimmed = note.trim();
  if (!trimmed) {
    db.prepare(
      "DELETE FROM product_notes WHERE site_id = ? AND product_id = ?"
    ).run(siteId, productId);
    return;
  }
  db.prepare(
    `INSERT INTO product_notes (site_id, product_id, note, updated_at)
     VALUES (?, ?, ?, datetime('now'))
     ON CONFLICT(site_id, product_id)
     DO UPDATE SET note = excluded.note, updated_at = datetime('now')`
  ).run(siteId, productId, trimmed.slice(0, 500));
}
