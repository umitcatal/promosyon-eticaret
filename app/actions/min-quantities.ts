"use server";

import { updateTag } from "next/cache";
import type { AdminActionState } from "@/app/actions/admin";
import { requireAdmin } from "@/lib/auth";
import { siteTag } from "@/lib/cache-tags";
import { db } from "@/lib/db";
import {
  deleteMinQuantityRule,
  saveMinQuantityRule,
} from "@/lib/min-quantities";
import { MAX_QUANTITY_PER_ITEM } from "@/lib/quantity";
import { getAdminSiteId } from "@/lib/site-request";

export type MinQuantityActionState = AdminActionState;

function parsePriceBound(raw: string): number | null | "invalid" {
  const trimmed = raw.trim();
  if (trimmed === "") return null;
  const value = Number(trimmed.replace(",", "."));
  return Number.isFinite(value) ? value : "invalid";
}

export async function saveMinQuantityRuleAction(
  _prevState: MinQuantityActionState,
  formData: FormData
): Promise<MinQuantityActionState> {
  await requireAdmin();
  const siteId = await getAdminSiteId();

  const ruleIdRaw = String(formData.get("ruleId") ?? "").trim();
  const ruleId = ruleIdRaw === "" ? null : Number(ruleIdRaw);
  if (ruleId !== null && (!Number.isInteger(ruleId) || ruleId <= 0)) {
    return { error: "Geçersiz kural." };
  }
  if (
    ruleId !== null &&
    !db
      .prepare("SELECT 1 AS found FROM min_quantity_rules WHERE id = ?")
      .get(ruleId)
  ) {
    return { error: "Kural bulunamadı." };
  }

  const scopeType = String(formData.get("scopeType") ?? "").trim();
  if (!["product", "category", "price"].includes(scopeType)) {
    return { error: "Geçersiz kural tipi." };
  }

  let productId: number | null = null;
  let categoryId: number | null = null;
  let priceAbove: number | null = null;
  let priceBelow: number | null = null;

  if (scopeType === "product") {
    const value = Number(String(formData.get("productId") ?? "").trim());
    if (!Number.isInteger(value) || value <= 0) {
      return { error: "Ürün seçilmelidir." };
    }
    if (!db.prepare("SELECT 1 AS found FROM products WHERE id = ?").get(value)) {
      return { error: "Ürün bulunamadı." };
    }
    productId = value;
  } else if (scopeType === "category") {
    const value = Number(String(formData.get("categoryId") ?? "").trim());
    if (!Number.isInteger(value) || value <= 0) {
      return { error: "Kategori seçilmelidir." };
    }
    if (!db.prepare("SELECT 1 AS found FROM categories WHERE id = ?").get(value)) {
      return { error: "Kategori bulunamadı." };
    }
    categoryId = value;
  } else {
    const aboveParsed = parsePriceBound(
      String(formData.get("priceAbove") ?? "")
    );
    const belowParsed = parsePriceBound(
      String(formData.get("priceBelow") ?? "")
    );
    if (aboveParsed === "invalid" || belowParsed === "invalid") {
      return { error: "Geçersiz fiyat sınırı." };
    }
    priceAbove = aboveParsed === null ? null : aboveParsed;
    priceBelow = belowParsed === null ? null : belowParsed;
    if (priceAbove === null && priceBelow === null) {
      return { error: "Fiyat aralığı için en az bir sınır girilmelidir." };
    }
    if (priceAbove !== null && priceAbove < 0) {
      return { error: "Alt sınır 0'dan küçük olamaz." };
    }
    if (priceBelow !== null && priceBelow <= 0) {
      return { error: "Üst sınır 0'dan büyük olmalıdır." };
    }
    if (
      priceAbove !== null &&
      priceBelow !== null &&
      priceAbove >= priceBelow
    ) {
      return { error: "Alt sınır, üst sınırdan küçük olmalıdır." };
    }
  }

  const minQuantity = Number(String(formData.get("minQuantity") ?? "").trim());
  if (
    !Number.isInteger(minQuantity) ||
    minQuantity < 1 ||
    minQuantity > MAX_QUANTITY_PER_ITEM
  ) {
    return {
      error: `Minimum adet 1 ile ${MAX_QUANTITY_PER_ITEM} arasında bir tam sayı olmalıdır.`,
    };
  }
  const isActive = formData.get("isActive") === "on";

  // Aynı ürün veya kategori için ikinci kural açılmasın: varsa güncelle.
  let effectiveRuleId = ruleId;
  if (effectiveRuleId === null && productId !== null) {
    const existing = db
      .prepare(
        "SELECT id FROM min_quantity_rules WHERE product_id = ? ORDER BY id LIMIT 1"
      )
      .get(productId) as { id: number } | undefined;
    if (existing) effectiveRuleId = existing.id;
  } else if (effectiveRuleId === null && categoryId !== null) {
    const existing = db
      .prepare(
        "SELECT id FROM min_quantity_rules WHERE category_id = ? ORDER BY id LIMIT 1"
      )
      .get(categoryId) as { id: number } | undefined;
    if (existing) effectiveRuleId = existing.id;
  }

  try {
    saveMinQuantityRule({
      ruleId: effectiveRuleId,
      productId,
      categoryId,
      priceAbove,
      priceBelow,
      minQuantity,
      isActive,
    });

    updateTag("catalog");
    updateTag(siteTag(siteId, "catalog"));

    return {
      ok: true,
      message: "Min. sipariş adeti kuralı kaydedildi.",
      nonce: crypto.randomUUID(),
    };
  } catch (error) {
    return { error: (error as Error).message };
  }
}

export async function deleteMinQuantityRuleAction(
  _prevState: MinQuantityActionState,
  formData: FormData
): Promise<MinQuantityActionState> {
  await requireAdmin();
  const siteId = await getAdminSiteId();

  const ruleId = Number(formData.get("ruleId"));
  if (!Number.isInteger(ruleId) || ruleId <= 0) {
    return { error: "Geçersiz kural." };
  }

  try {
    deleteMinQuantityRule(ruleId);

    updateTag("catalog");
    updateTag(siteTag(siteId, "catalog"));

    return {
      ok: true,
      message: "Min. sipariş adeti kuralı silindi.",
      nonce: crypto.randomUUID(),
    };
  } catch (error) {
    return { error: (error as Error).message };
  }
}
