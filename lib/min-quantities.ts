import { db } from "./db";
import { MAX_QUANTITY_PER_ITEM } from "./quantity";

export type MinQuantityRule = {
  id: number;
  product_id: number | null;
  category_id: number | null;
  price_above: number | null;
  price_below: number | null;
  min_quantity: number;
  is_active: number;
  created_at: string;
  updated_at: string;
};

export type AdminMinQuantityRule = MinQuantityRule & {
  product_name: string | null;
  product_code: string | null;
};

export function getActiveMinQuantityRules(): MinQuantityRule[] {
  return db
    .prepare(
      "SELECT * FROM min_quantity_rules WHERE is_active = 1 ORDER BY id"
    )
    .all() as MinQuantityRule[];
}

export function fetchAdminMinQuantityRules(): AdminMinQuantityRule[] {
  return db
    .prepare(
      `SELECT r.*, p.name AS product_name, p.code AS product_code
       FROM min_quantity_rules r
       LEFT JOIN products p ON p.id = r.product_id
       ORDER BY (r.product_id IS NOT NULL) DESC,
                (r.category_id IS NOT NULL) DESC,
                r.id`
    )
    .all() as AdminMinQuantityRule[];
}

function loadCategoryParents(): Map<number, number | null> {
  const rows = db
    .prepare("SELECT id, parent_id FROM categories")
    .all() as { id: number; parent_id: number | null }[];
  return new Map(rows.map((row) => [row.id, row.parent_id]));
}

/**
 * Ürün kuralı > kategori kuralı (en spesifik) > fiyat aralığı kuralı öncelik
 * sırasıyla çözümlenir. Çakışan fiyat kurallarından en dar aralık kazanır;
 * eşitlik halinde daha yüksek minimum adet uygulanır.
 */
export function resolveMinQuantity(
  productId: number,
  categoryId: number | null,
  price: number | null,
  rules: MinQuantityRule[],
  parents?: Map<number, number | null>
): number {
  const activeRules = rules.filter((rule) => rule.is_active === 1);
  const productRule = activeRules.find(
    (rule) => rule.product_id === productId
  );
  if (productRule) return productRule.min_quantity;

  if (categoryId !== null) {
    const byCategory = new Map<number, MinQuantityRule>();
    for (const rule of activeRules) {
      if (rule.category_id !== null) {
        byCategory.set(rule.category_id, rule);
      }
    }
    if (byCategory.size > 0) {
      const parentMap = parents ?? loadCategoryParents();
      let current: number | null = categoryId;
      let depth = 0;
      while (current !== null && depth < 20) {
        const rule = byCategory.get(current);
        if (rule) return rule.min_quantity;
        current = parentMap.get(current) ?? null;
        depth += 1;
      }
    }
  }

  if (price !== null) {
    let best: MinQuantityRule | null = null;
    let bestWidth = Number.POSITIVE_INFINITY;
    const priceRules = activeRules.filter(
      (rule) => rule.product_id === null && rule.category_id === null
    );
    for (const rule of priceRules) {
      if (rule.price_above !== null && price < rule.price_above) continue;
      if (rule.price_below !== null && price >= rule.price_below) continue;
      const width =
        (rule.price_below ?? Number.POSITIVE_INFINITY) -
        (rule.price_above ?? Number.NEGATIVE_INFINITY);
      if (
        best === null ||
        width < bestWidth ||
        (width === bestWidth && rule.min_quantity > best.min_quantity)
      ) {
        best = rule;
        bestWidth = width;
      }
    }
    if (best) return best.min_quantity;
  }

  return 1;
}

export type MinQuantityInput = {
  variantId: number;
  productId: number;
  categoryId: number | null;
  price: number | null;
};

export function resolveMinQuantities(
  items: MinQuantityInput[]
): Map<number, number> {
  const result = new Map<number, number>();
  if (items.length === 0) return result;
  const rules = getActiveMinQuantityRules();
  const parents = rules.some((rule) => rule.category_id !== null)
    ? loadCategoryParents()
    : undefined;
  for (const item of items) {
    result.set(
      item.variantId,
      resolveMinQuantity(
        item.productId,
        item.categoryId,
        item.price,
        rules,
        parents
      )
    );
  }
  return result;
}

export function saveMinQuantityRule(input: {
  ruleId: number | null;
  productId: number | null;
  categoryId: number | null;
  priceAbove: number | null;
  priceBelow: number | null;
  minQuantity: number;
  isActive: boolean;
}): { ruleId: number } {
  const minQuantity = Math.min(
    MAX_QUANTITY_PER_ITEM,
    Math.max(1, Math.trunc(input.minQuantity))
  );

  const run = db.transaction(() => {
    if (input.ruleId !== null) {
      db.prepare(
        `UPDATE min_quantity_rules
         SET product_id = ?, category_id = ?, price_above = ?, price_below = ?,
             min_quantity = ?, is_active = ?, updated_at = datetime('now')
         WHERE id = ?`
      ).run(
        input.productId,
        input.categoryId,
        input.priceAbove,
        input.priceBelow,
        minQuantity,
        input.isActive ? 1 : 0,
        input.ruleId
      );
      return { ruleId: input.ruleId };
    }

    const info = db
      .prepare(
        `INSERT INTO min_quantity_rules
           (product_id, category_id, price_above, price_below, min_quantity, is_active)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(
        input.productId,
        input.categoryId,
        input.priceAbove,
        input.priceBelow,
        minQuantity,
        input.isActive ? 1 : 0
      );
    return { ruleId: Number(info.lastInsertRowid) };
  });

  return run.immediate();
}

export function deleteMinQuantityRule(ruleId: number): void {
  db.prepare("DELETE FROM min_quantity_rules WHERE id = ?").run(ruleId);
}
