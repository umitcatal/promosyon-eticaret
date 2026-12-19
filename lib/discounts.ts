import { db } from "./db";

export type DiscountRule = {
  id: number;
  category_id: number | null;
  percent: number;
  is_active: number;
  created_at: string;
  updated_at: string;
  excluded_category_ids: number[];
};

export type ProfitRule = {
  id: number;
  category_id: number | null;
  percent: number;
  is_active: number;
  created_at: string;
  updated_at: string;
  excluded_category_ids: number[];
};

type ScopedRule = {
  id: number;
  category_id: number | null;
  percent: number;
  excluded_category_ids: number[];
};

export type PriceHistoryAction =
  | "discount_apply"
  | "discount_update"
  | "discount_remove"
  | "profit_apply"
  | "profit_update"
  | "profit_remove"
  | "xml_sync"
  | "manual_edit";

export type PriceSyncEntry = {
  variantId: number;
  oldPrice: number | null;
};

export type ManualWriteEntry = {
  variantId: number;
  price: number | null;
  oldPrice: number | null;
};

export type ManualPriceSnapshot = {
  price: number | null;
  source_price: number | null;
  base_price: number | null;
};

/**
 * Edit forms show the effective price. When the submitted price still matches
 * the current effective price of a variant with rules applied, keep using the
 * stored source price so saving doesn't stack rules again.
 */
export function resolveManualEntryPrice(
  submittedPrice: number | null,
  before: ManualPriceSnapshot | null | undefined
): number | null {
  if (
    submittedPrice === null ||
    !before ||
    before.price === null ||
    Math.abs(submittedPrice - before.price) > EPSILON
  ) {
    return submittedPrice;
  }
  if (before.source_price === null && before.base_price === null) {
    return submittedPrice;
  }
  return before.source_price ?? before.base_price ?? submittedPrice;
}

export type PriceHistoryRow = {
  id: number;
  variant_id: number | null;
  product_id: number;
  old_price: number | null;
  new_price: number | null;
  action: string;
  rule_id: number | null;
  percent: number | null;
  created_at: string;
  product_name: string;
  product_code: string | null;
  variant_name: string | null;
};

const EPSILON = 1e-9;

export function roundPrice(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function discountedPrice(base: number, percent: number): number {
  return roundPrice(base * (1 - percent / 100));
}

function loadExclusionsByRule(table: string): Map<number, number[]> {
  const rows = db
    .prepare(
      `SELECT rule_id, category_id FROM ${table} ORDER BY rule_id, category_id`
    )
    .all() as { rule_id: number; category_id: number }[];
  const map = new Map<number, number[]>();
  for (const row of rows) {
    const list = map.get(row.rule_id) ?? [];
    list.push(row.category_id);
    map.set(row.rule_id, list);
  }
  return map;
}

function attachDiscountExclusions(rules: DiscountRule[]): DiscountRule[] {
  const exclusions = loadExclusionsByRule("discount_rule_exclusions");
  return rules.map((rule) => ({
    ...rule,
    excluded_category_ids: exclusions.get(rule.id) ?? [],
  }));
}

function attachProfitExclusions(rules: ProfitRule[]): ProfitRule[] {
  const exclusions = loadExclusionsByRule("profit_rule_exclusions");
  return rules.map((rule) => ({
    ...rule,
    excluded_category_ids: exclusions.get(rule.id) ?? [],
  }));
}

export function getActiveDiscountRules(): DiscountRule[] {
  return attachDiscountExclusions(
    db
      .prepare("SELECT * FROM discount_rules WHERE is_active = 1")
      .all() as DiscountRule[]
  );
}

export function getActiveProfitRules(): ProfitRule[] {
  return attachProfitExclusions(
    db
      .prepare("SELECT * FROM profit_rules WHERE is_active = 1")
      .all() as ProfitRule[]
  );
}

function loadCategoryParents(): Map<number, number | null> {
  const rows = db
    .prepare("SELECT id, parent_id FROM categories")
    .all() as { id: number; parent_id: number | null }[];
  return new Map(rows.map((row) => [row.id, row.parent_id]));
}

function ruleExcludesChain(rule: ScopedRule, chain: number[]): boolean {
  const excluded = rule.excluded_category_ids;
  if (!excluded || excluded.length === 0) return false;
  return excluded.some((id) => chain.includes(id));
}

function resolveRuleForCategory<T extends ScopedRule>(
  categoryId: number | null,
  activeRules: T[],
  parents?: Map<number, number | null>
): T | null {
  const globalRule = activeRules.find((rule) => rule.category_id === null);
  if (categoryId === null) {
    return globalRule ?? null;
  }

  const byCategory = new Map<number, T>();
  for (const rule of activeRules) {
    if (rule.category_id !== null) byCategory.set(rule.category_id, rule);
  }

  const parentMap = parents ?? loadCategoryParents();
  const chain: number[] = [];
  let current: number | null = categoryId;
  let depth = 0;
  while (current !== null && depth < 20) {
    chain.push(current);
    current = parentMap.get(current) ?? null;
    depth += 1;
  }

  for (const node of chain) {
    const rule = byCategory.get(node);
    if (rule && !ruleExcludesChain(rule, chain)) return rule;
  }

  if (globalRule && !ruleExcludesChain(globalRule, chain)) {
    return globalRule;
  }
  return null;
}

export function getEffectiveRuleForCategory(
  categoryId: number | null,
  activeRules: DiscountRule[],
  parents?: Map<number, number | null>
): DiscountRule | null {
  return resolveRuleForCategory(categoryId, activeRules, parents);
}

export function getEffectiveProfitRuleForCategory(
  categoryId: number | null,
  activeRules: ProfitRule[],
  parents?: Map<number, number | null>
): ProfitRule | null {
  return resolveRuleForCategory(categoryId, activeRules, parents);
}

export function getEffectiveRuleForProduct(
  productId: number,
  activeRules: DiscountRule[]
): DiscountRule | null {
  const row = db
    .prepare("SELECT category_id FROM products WHERE id = ?")
    .get(productId) as { category_id: number | null } | undefined;
  return getEffectiveRuleForCategory(row?.category_id ?? null, activeRules);
}

export function collectCategorySubtreeIds(rootId: number): number[] {
  const parents = loadCategoryParents();
  const children = new Map<number, number[]>();
  for (const [id, parentId] of parents) {
    if (parentId === null) continue;
    const list = children.get(parentId) ?? [];
    list.push(id);
    children.set(parentId, list);
  }

  const ids: number[] = [];
  const queue = [rootId];
  while (queue.length > 0) {
    const current = queue.shift() as number;
    ids.push(current);
    queue.push(...(children.get(current) ?? []));
  }
  return ids;
}

type VariantState = {
  id: number;
  price: number | null;
  base_price: number | null;
  source_price: number | null;
  discount_rule_id: number | null;
  profit_rule_id: number | null;
  product_id: number;
  category_id: number | null;
  deleted_at: string | null;
};

const insertHistory = db.prepare(
  `INSERT INTO price_history
     (variant_id, product_id, old_price, new_price, action, rule_id, percent)
   VALUES (?, ?, ?, ?, ?, ?, ?)`
);

function logPriceHistory(row: {
  variantId: number;
  productId: number;
  oldPrice: number | null;
  newPrice: number | null;
  action: PriceHistoryAction;
  ruleId: number | null;
  percent: number | null;
}): void {
  insertHistory.run(
    row.variantId,
    row.productId,
    row.oldPrice,
    row.newPrice,
    row.action,
    row.ruleId,
    row.percent
  );
}

const touchProductUpdatedAt = db.prepare(
  "UPDATE products SET updated_at = datetime('now') WHERE id = ?"
);

function touchProducts(productIds: Iterable<number>): void {
  for (const productId of new Set(productIds)) {
    touchProductUpdatedAt.run(productId);
  }
}

const selectVariantState = db.prepare(
  `SELECT v.id, v.price, v.base_price, v.source_price, v.discount_rule_id,
          v.profit_rule_id, v.product_id, p.category_id, p.deleted_at
   FROM variants v
   JOIN products p ON p.id = v.product_id
   WHERE v.id = ?`
);

const updateVariantPricing = db.prepare(
  `UPDATE variants
   SET source_price = ?, base_price = ?, price = ?,
       profit_rule_id = ?, discount_rule_id = ?, updated_at = datetime('now')
   WHERE id = ?`
);

const clearVariantRules = db.prepare(
  `UPDATE variants
   SET source_price = NULL, base_price = NULL,
       profit_rule_id = NULL, discount_rule_id = NULL,
       updated_at = datetime('now')
   WHERE id = ?`
);

type PricingState = {
  source_price: number | null;
  base_price: number | null;
  price: number;
  profit_rule_id: number | null;
  discount_rule_id: number | null;
};

/**
 * Effective price = sourcePrice * (1 + profit%) * (1 - discount%).
 * Profit is applied first, then the discount; profit-adjusted price is what
 * gets shown as the crossed-out base price.
 */
function computePricing(
  sourcePrice: number,
  profitRule: ProfitRule | null,
  discountRule: DiscountRule | null
): PricingState {
  const markedUp = profitRule
    ? roundPrice(sourcePrice * (1 + profitRule.percent / 100))
    : sourcePrice;
  const price = discountRule
    ? discountedPrice(markedUp, discountRule.percent)
    : markedUp;
  return {
    source_price: profitRule || discountRule ? sourcePrice : null,
    base_price: discountRule ? markedUp : null,
    price,
    profit_rule_id: profitRule?.id ?? null,
    discount_rule_id: discountRule?.id ?? null,
  };
}

function pricingDiffers(state: VariantState, next: PricingState): boolean {
  return (
    state.price === null ||
    Math.abs(next.price - state.price) > EPSILON ||
    state.base_price !== next.base_price ||
    state.source_price !== next.source_price ||
    state.profit_rule_id !== next.profit_rule_id ||
    state.discount_rule_id !== next.discount_rule_id
  );
}

function hasRuleState(state: VariantState): boolean {
  return (
    state.source_price !== null ||
    state.base_price !== null ||
    state.profit_rule_id !== null ||
    state.discount_rule_id !== null
  );
}

/**
 * Recomputes effective prices for the given variants against the active rules.
 * Invariants: source_price holds the untouched source price while any rule
 * applies; base_price holds the pre-discount (profit-adjusted) price while a
 * discount applies. Never compounds.
 */
export function recomputeVariantPrices(
  variantIds: number[],
  opts?: { historyAction?: PriceHistoryAction }
): number {
  const uniqueIds = [...new Set(variantIds)];
  if (uniqueIds.length === 0) return 0;
  const run = db.transaction(() =>
    recomputeInTransaction(uniqueIds, opts?.historyAction)
  );
  return run.immediate();
}

function recomputeInTransaction(
  variantIds: number[],
  historyAction?: PriceHistoryAction
): number {
  const activeDiscountRules = getActiveDiscountRules();
  const activeProfitRules = getActiveProfitRules();
  const parents = loadCategoryParents();
  const changedProductIds = new Set<number>();
  let changed = 0;

  for (const variantId of variantIds) {
    const state = selectVariantState.get(variantId) as VariantState | undefined;
    if (!state) continue;

    if (state.price === null) {
      if (hasRuleState(state) && clearVariantRules.run(variantId).changes > 0) {
        changedProductIds.add(state.product_id);
      }
      continue;
    }

    if (state.deleted_at !== null) {
      if (hasRuleState(state) && clearVariantRules.run(variantId).changes > 0) {
        changedProductIds.add(state.product_id);
      }
      continue;
    }

    const sourcePrice = state.source_price ?? state.base_price ?? state.price;
    const profitRule = getEffectiveProfitRuleForCategory(
      state.category_id,
      activeProfitRules,
      parents
    );
    const discountRule = getEffectiveRuleForCategory(
      state.category_id,
      activeDiscountRules,
      parents
    );
    const next = computePricing(sourcePrice, profitRule, discountRule);
    if (!pricingDiffers(state, next)) continue;

    updateVariantPricing.run(
      next.source_price,
      next.base_price,
      next.price,
      next.profit_rule_id,
      next.discount_rule_id,
      variantId
    );
    changedProductIds.add(state.product_id);

    const action = resolveHistoryAction(state, next, profitRule, discountRule, historyAction);
    const rule = action.startsWith("profit")
      ? profitRule
      : (discountRule ?? profitRule);
    logPriceHistory({
      variantId,
      productId: state.product_id,
      oldPrice: state.price,
      newPrice: next.price,
      action,
      ruleId: rule?.id ?? null,
      percent: rule?.percent ?? null,
    });
    changed += 1;
  }
  touchProducts(changedProductIds);
  return changed;
}

function resolveHistoryAction(
  state: VariantState,
  next: PricingState,
  profitRule: ProfitRule | null,
  discountRule: DiscountRule | null,
  explicit?: PriceHistoryAction
): PriceHistoryAction {
  if (explicit) return explicit;
  if (next.profit_rule_id !== state.profit_rule_id) {
    return next.profit_rule_id === null ? "profit_remove" : "profit_apply";
  }
  if (next.discount_rule_id !== state.discount_rule_id) {
    return next.discount_rule_id === null ? "discount_remove" : "discount_apply";
  }
  if (profitRule) return "profit_update";
  if (discountRule) return "discount_update";
  return state.profit_rule_id !== null ? "profit_remove" : "discount_remove";
}

function scopeVariantIds(categoryId: number | null): number[] {
  const rows =
    categoryId === null
      ? (db
          .prepare(
            `SELECT v.id FROM variants v
             JOIN products p ON p.id = v.product_id
             WHERE p.deleted_at IS NULL`
          )
          .all() as { id: number }[])
      : (db
          .prepare(
            `SELECT v.id FROM variants v
             JOIN products p ON p.id = v.product_id
             WHERE p.deleted_at IS NULL AND p.category_id IN (${collectCategorySubtreeIds(categoryId)
               .map(() => "?")
               .join(", ")})`
          )
          .all(...collectCategorySubtreeIds(categoryId)) as { id: number }[]);
  return rows.map((row) => row.id);
}

function restoreRuleVariants(
  ruleId: number,
  action: PriceHistoryAction
): number[] {
  const rows = db
    .prepare(
      `SELECT id, price, base_price, product_id
       FROM variants WHERE discount_rule_id = ?`
    )
    .all(ruleId) as {
    id: number;
    price: number | null;
    base_price: number | null;
    product_id: number;
  }[];

  const restore = db.prepare(
    `UPDATE variants
     SET price = ?,
         source_price = CASE WHEN profit_rule_id IS NULL THEN NULL ELSE source_price END,
         base_price = NULL, discount_rule_id = NULL,
         updated_at = datetime('now')
     WHERE id = ?`
  );

  const restoredIds: number[] = [];
  const restoredProductIds = new Set<number>();
  for (const row of rows) {
    if (row.base_price === null) {
      const info = db
        .prepare(
          `UPDATE variants
           SET source_price = CASE WHEN profit_rule_id IS NULL THEN NULL ELSE source_price END,
               discount_rule_id = NULL, updated_at = datetime('now')
           WHERE id = ?`
        )
        .run(row.id);
      if (info.changes > 0) restoredProductIds.add(row.product_id);
      continue;
    }
    restore.run(row.base_price, row.id);
    restoredIds.push(row.id);
    restoredProductIds.add(row.product_id);
    logPriceHistory({
      variantId: row.id,
      productId: row.product_id,
      oldPrice: row.price,
      newPrice: row.base_price,
      action,
      ruleId,
      percent: null,
    });
  }
  touchProducts(restoredProductIds);
  return restoredIds;
}

function sameIds(a: number[], b: number[]): boolean {
  if (a.length !== b.length) return false;
  const sortedA = [...a].sort((x, y) => x - y);
  const sortedB = [...b].sort((x, y) => x - y);
  return sortedA.every((value, index) => value === sortedB[index]);
}

export function saveDiscountRule(input: {
  ruleId: number | null;
  categoryId: number | null;
  percent: number;
  isActive: boolean;
  excludedCategoryIds: number[];
}): { ruleId: number; changed: number; restored: number } {
  const percent = roundPrice(input.percent);
  const excludedIds = [...new Set(input.excludedCategoryIds)].sort(
    (a, b) => a - b
  );

  const run = db.transaction(() => {
    const existing = input.ruleId
      ? (db
          .prepare("SELECT * FROM discount_rules WHERE id = ?")
          .get(input.ruleId) as DiscountRule | undefined)
      : undefined;

    if (existing) {
      const existingExcluded = (
        db
          .prepare(
            "SELECT category_id FROM discount_rule_exclusions WHERE rule_id = ?"
          )
          .all(existing.id) as { category_id: number }[]
      ).map((row) => row.category_id);
      const unchanged =
        existing.percent === percent &&
        existing.category_id === input.categoryId &&
        existing.is_active === (input.isActive ? 1 : 0) &&
        sameIds(existingExcluded, excludedIds);
      if (unchanged) {
        return { ruleId: existing.id, changed: 0, restored: 0 };
      }
    }

    let restoredIds: number[] = [];
    let restored = 0;
    if (existing && (input.categoryId !== existing.category_id || !input.isActive)) {
      restoredIds = restoreRuleVariants(existing.id, "discount_remove");
      restored = restoredIds.length;
    }

    const ruleId =
      existing?.id ??
      Number(
        (
          db
            .prepare(
              `INSERT INTO discount_rules (category_id, percent, is_active)
               VALUES (?, ?, ?)`
            )
            .run(input.categoryId, percent, input.isActive ? 1 : 0) as {
            lastInsertRowid: number;
          }
        ).lastInsertRowid
      );

    if (existing) {
      db.prepare(
        `UPDATE discount_rules
         SET category_id = ?, percent = ?, is_active = ?, updated_at = datetime('now')
         WHERE id = ?`
      ).run(input.categoryId, percent, input.isActive ? 1 : 0, existing.id);
    }

    db.prepare("DELETE FROM discount_rule_exclusions WHERE rule_id = ?").run(
      ruleId
    );
    const insertExclusion = db.prepare(
      "INSERT INTO discount_rule_exclusions (rule_id, category_id) VALUES (?, ?)"
    );
    for (const excludedCategoryId of excludedIds) {
      insertExclusion.run(ruleId, excludedCategoryId);
    }

    let changed = 0;
    if (input.isActive) {
      const scope = scopeVariantIds(input.categoryId);
      const ids = [...new Set([...scope, ...restoredIds])];
      changed = recomputeInTransaction(ids, "discount_update");
    }

    return { ruleId, changed, restored };
  });

  return run.immediate();
}

export function saveProfitRule(input: {
  ruleId: number | null;
  categoryId: number | null;
  percent: number;
  isActive: boolean;
  excludedCategoryIds: number[];
}): { ruleId: number; changed: number; restored: number } {
  const percent = roundPrice(input.percent);
  const excludedIds = [...new Set(input.excludedCategoryIds)].sort(
    (a, b) => a - b
  );

  const run = db.transaction(() => {
    const existing = input.ruleId
      ? (db
          .prepare("SELECT * FROM profit_rules WHERE id = ?")
          .get(input.ruleId) as ProfitRule | undefined)
      : undefined;

    if (existing) {
      const existingExcluded = (
        db
          .prepare(
            "SELECT category_id FROM profit_rule_exclusions WHERE rule_id = ?"
          )
          .all(existing.id) as { category_id: number }[]
      ).map((row) => row.category_id);
      const unchanged =
        existing.percent === percent &&
        existing.category_id === input.categoryId &&
        existing.is_active === (input.isActive ? 1 : 0) &&
        sameIds(existingExcluded, excludedIds);
      if (unchanged) {
        return { ruleId: existing.id, changed: 0, restored: 0 };
      }
    }

    const previouslyAffected = existing
      ? (db
          .prepare("SELECT id FROM variants WHERE profit_rule_id = ?")
          .all(existing.id) as { id: number }[]).map((row) => row.id)
      : [];

    const ruleId =
      existing?.id ??
      Number(
        (
          db
            .prepare(
              `INSERT INTO profit_rules (category_id, percent, is_active)
               VALUES (?, ?, ?)`
            )
            .run(input.categoryId, percent, input.isActive ? 1 : 0) as {
            lastInsertRowid: number;
          }
        ).lastInsertRowid
      );

    if (existing) {
      db.prepare(
        `UPDATE profit_rules
         SET category_id = ?, percent = ?, is_active = ?, updated_at = datetime('now')
         WHERE id = ?`
      ).run(input.categoryId, percent, input.isActive ? 1 : 0, existing.id);
    }

    db.prepare("DELETE FROM profit_rule_exclusions WHERE rule_id = ?").run(
      ruleId
    );
    const insertExclusion = db.prepare(
      "INSERT INTO profit_rule_exclusions (rule_id, category_id) VALUES (?, ?)"
    );
    for (const excludedCategoryId of excludedIds) {
      insertExclusion.run(ruleId, excludedCategoryId);
    }

    let changed = 0;
    let restored = 0;
    if (input.isActive) {
      const scope = scopeVariantIds(input.categoryId);
      const ids = [...new Set([...scope, ...previouslyAffected])];
      changed = recomputeInTransaction(ids);
    } else {
      restored = recomputeInTransaction(previouslyAffected);
    }

    return { ruleId, changed, restored };
  });

  return run.immediate();
}

export function deleteProfitRule(ruleId: number): { restored: number } {
  const run = db.transaction(() => {
    const affected = (
      db
        .prepare("SELECT id FROM variants WHERE profit_rule_id = ?")
        .all(ruleId) as { id: number }[]
    ).map((row) => row.id);
    db.prepare("DELETE FROM profit_rules WHERE id = ?").run(ruleId);
    const restored = recomputeInTransaction(affected);
    return { restored };
  });

  return run.immediate();
}

export function deleteDiscountRule(ruleId: number): {
  restored: number;
  reapplied: number;
} {
  const run = db.transaction(() => {
    const restoredIds = restoreRuleVariants(ruleId, "discount_remove");
    db.prepare("DELETE FROM discount_rules WHERE id = ?").run(ruleId);
    const reapplied = recomputeInTransaction(restoredIds, "discount_apply");
    return { restored: restoredIds.length, reapplied };
  });
  return run.immediate();
}

export function recomputeDiscountsForProductIds(productIds: number[]): number {
  if (productIds.length === 0) return 0;
  const placeholders = productIds.map(() => "?").join(", ");
  const rows = db
    .prepare(
      `SELECT id FROM variants WHERE product_id IN (${placeholders})`
    )
    .all(...productIds) as { id: number }[];
  return recomputeVariantPrices(rows.map((row) => row.id));
}

/**
 * Caller has already written the new (source) price into variants.price inside
 * its own transaction. Treats the written price as the new source price and
 * re-applies profit + discount rules on top; clears rule fields when none apply.
 */
export function applyDiscountAfterManualWrite(
  entries: ManualWriteEntry[]
): void {
  if (entries.length === 0) return;
  const activeDiscountRules = getActiveDiscountRules();
  const activeProfitRules = getActiveProfitRules();
  const parents = loadCategoryParents();
  const changedProductIds = new Set<number>();

  for (const entry of entries) {
    const state = selectVariantState.get(entry.variantId) as
      | VariantState
      | undefined;
    if (!state) continue;

    if (entry.price === null) {
      if (clearVariantRules.run(entry.variantId).changes > 0) {
        changedProductIds.add(state.product_id);
      }
      logPriceHistory({
        variantId: entry.variantId,
        productId: state.product_id,
        oldPrice: entry.oldPrice,
        newPrice: null,
        action: "manual_edit",
        ruleId: null,
        percent: null,
      });
      continue;
    }

    const deleted = state.deleted_at !== null;
    const profitRule = deleted
      ? null
      : getEffectiveProfitRuleForCategory(
          state.category_id,
          activeProfitRules,
          parents
        );
    const discountRule = deleted
      ? null
      : getEffectiveRuleForCategory(
          state.category_id,
          activeDiscountRules,
          parents
        );
    const next = computePricing(entry.price, profitRule, discountRule);
    if (pricingDiffers(state, next)) {
      updateVariantPricing.run(
        next.source_price,
        next.base_price,
        next.price,
        next.profit_rule_id,
        next.discount_rule_id,
        entry.variantId
      );
      changedProductIds.add(state.product_id);
    }

    const rule = next.discount_rule_id !== null ? discountRule : profitRule;
    const priceChanged =
      entry.oldPrice !== null &&
      Math.abs(next.price - entry.oldPrice) > EPSILON;
    if (priceChanged || (entry.oldPrice === null && rule !== null)) {
      logPriceHistory({
        variantId: entry.variantId,
        productId: state.product_id,
        oldPrice: entry.oldPrice,
        newPrice: next.price,
        action: "manual_edit",
        ruleId: rule?.id ?? null,
        percent: rule?.percent ?? null,
      });
    }
  }
  touchProducts(changedProductIds);
}

/**
 * Post-sync hook: for variants whose price was overwritten with a fresh XML
 * price, adopts that price as the new source price and re-applies active rules.
 */
export function reapplyDiscountsAfterSync(entries: PriceSyncEntry[]): number {
  const unique = new Map<number, number | null>();
  for (const entry of entries) unique.set(entry.variantId, entry.oldPrice);
  if (unique.size === 0) return 0;

  const run = db.transaction(() => {
    const activeDiscountRules = getActiveDiscountRules();
    const activeProfitRules = getActiveProfitRules();
    const parents = loadCategoryParents();
    const changedProductIds = new Set<number>();
    let changed = 0;

    for (const [variantId, oldPrice] of unique) {
      const state = selectVariantState.get(variantId) as
        | VariantState
        | undefined;
      if (!state) continue;

      if (state.price === null) {
        if (hasRuleState(state) && clearVariantRules.run(variantId).changes > 0) {
          changedProductIds.add(state.product_id);
        }
        continue;
      }

      if (state.deleted_at !== null) {
        if (hasRuleState(state) && clearVariantRules.run(variantId).changes > 0) {
          changedProductIds.add(state.product_id);
        }
        continue;
      }

      // The sync already wrote the fresh XML price into variants.price.
      const sourcePrice = state.price;
      const profitRule = getEffectiveProfitRuleForCategory(
        state.category_id,
        activeProfitRules,
        parents
      );
      const discountRule = getEffectiveRuleForCategory(
        state.category_id,
        activeDiscountRules,
        parents
      );
      const next = computePricing(sourcePrice, profitRule, discountRule);
      const rule = next.discount_rule_id !== null ? discountRule : profitRule;

      if (pricingDiffers(state, next)) {
        updateVariantPricing.run(
          next.source_price,
          next.base_price,
          next.price,
          next.profit_rule_id,
          next.discount_rule_id,
          variantId
        );
        changedProductIds.add(state.product_id);
        logPriceHistory({
          variantId,
          productId: state.product_id,
          oldPrice,
          newPrice: next.price,
          action: "xml_sync",
          ruleId: rule?.id ?? null,
          percent: rule?.percent ?? null,
        });
        changed += 1;
      } else if (
        !rule &&
        oldPrice !== null &&
        Math.abs(next.price - oldPrice) > EPSILON
      ) {
        logPriceHistory({
          variantId,
          productId: state.product_id,
          oldPrice,
          newPrice: next.price,
          action: "xml_sync",
          ruleId: null,
          percent: null,
        });
      }
    }
    touchProducts(changedProductIds);
    return changed;
  });

  return run.immediate();
}

export function fetchDiscountRules(): DiscountRule[] {
  return attachDiscountExclusions(
    db
      .prepare(
        "SELECT * FROM discount_rules ORDER BY (category_id IS NOT NULL), id"
      )
      .all() as DiscountRule[]
  );
}

export function fetchProfitRules(): ProfitRule[] {
  return attachProfitExclusions(
    db
      .prepare(
        "SELECT * FROM profit_rules ORDER BY (category_id IS NOT NULL), id"
      )
      .all() as ProfitRule[]
  );
}

export function fetchRecentPriceHistory(limit = 50): PriceHistoryRow[] {
  return db
    .prepare(
      `SELECT h.*, p.name AS product_name, p.code AS product_code,
              v.attr_name AS variant_name
       FROM price_history h
       LEFT JOIN products p ON p.id = h.product_id
       LEFT JOIN variants v ON v.id = h.variant_id
       ORDER BY h.id DESC
       LIMIT ?`
    )
    .all(limit) as PriceHistoryRow[];
}
