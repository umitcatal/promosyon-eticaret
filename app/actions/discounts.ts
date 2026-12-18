"use server";

import { updateTag } from "next/cache";
import type { AdminActionState } from "@/app/actions/admin";
import { requireAdmin } from "@/lib/auth";
import { siteTag } from "@/lib/cache-tags";
import { db } from "@/lib/db";
import {
  deleteDiscountRule,
  deleteProfitRule,
  saveDiscountRule,
  saveProfitRule,
} from "@/lib/discounts";
import { getAdminSiteId } from "@/lib/site-request";

export type DiscountActionState = AdminActionState & {
  changed?: number;
  restored?: number;
  reapplied?: number;
};

function parseRuleInput(formData: FormData): {
  ruleId: number | null;
  categoryId: number | null;
  percent: number;
  isActive: boolean;
  excludedCategoryIds: number[];
} | { error: string } {
  const ruleIdRaw = String(formData.get("ruleId") ?? "").trim();
  const ruleId = ruleIdRaw === "" ? null : Number(ruleIdRaw);
  if (ruleId !== null && (!Number.isInteger(ruleId) || ruleId <= 0)) {
    return { error: "Geçersiz indirim kuralı." };
  }
  if (
    ruleId !== null &&
    !db.prepare("SELECT 1 AS found FROM discount_rules WHERE id = ?").get(ruleId)
  ) {
    return { error: "İndirim kuralı bulunamadı." };
  }

  const categoryRaw = String(formData.get("categoryId") ?? "").trim();
  const categoryId = categoryRaw === "" ? null : Number(categoryRaw);
  if (
    categoryId !== null &&
    (!Number.isInteger(categoryId) || categoryId <= 0)
  ) {
    return { error: "Geçersiz kategori." };
  }
  if (
    categoryId !== null &&
    !db.prepare("SELECT 1 AS found FROM categories WHERE id = ?").get(categoryId)
  ) {
    return { error: "Kategori bulunamadı." };
  }

  const percent = Number(
    String(formData.get("percent") ?? "").trim().replace(",", ".")
  );
  if (!Number.isFinite(percent) || percent < 1 || percent > 99) {
    return { error: "İndirim oranı %1 ile %99 arasında olmalıdır." };
  }

  const excludedCategoryIds: number[] = [];
  const excludedRaw = String(formData.get("excludedCategoryIds") ?? "").trim();
  if (excludedRaw !== "") {
    for (const part of excludedRaw.split(",")) {
      const value = Number(part.trim());
      if (!Number.isInteger(value) || value <= 0) {
        return { error: "Geçersiz hariç tutulan kategori." };
      }
      if (value !== categoryId && !excludedCategoryIds.includes(value)) {
        excludedCategoryIds.push(value);
      }
    }
    if (excludedCategoryIds.length > 0) {
      const placeholders = excludedCategoryIds.map(() => "?").join(", ");
      const found = db
        .prepare(
          `SELECT COUNT(*) AS count FROM categories WHERE id IN (${placeholders})`
        )
        .get(...excludedCategoryIds) as { count: number };
      if (found.count !== excludedCategoryIds.length) {
        return { error: "Hariç tutulan kategori bulunamadı." };
      }
    }
  }

  return {
    ruleId,
    categoryId,
    percent,
    isActive: formData.get("isActive") === "on",
    excludedCategoryIds,
  };
}

export async function saveDiscountRuleAction(
  _prevState: DiscountActionState,
  formData: FormData
): Promise<DiscountActionState> {
  await requireAdmin();
  const siteId = await getAdminSiteId();

  const input = parseRuleInput(formData);
  if ("error" in input) return { error: input.error };

  // Aynı kapsamda ikinci kural açılmasın: varsa mevcut kuralı güncelle.
  let ruleId = input.ruleId;
  if (ruleId === null) {
    const existing = input.categoryId === null
      ? (db
          .prepare(
            "SELECT id FROM discount_rules WHERE category_id IS NULL ORDER BY id LIMIT 1"
          )
          .get() as { id: number } | undefined)
      : (db
          .prepare(
            "SELECT id FROM discount_rules WHERE category_id = ? ORDER BY id LIMIT 1"
          )
          .get(input.categoryId) as { id: number } | undefined);
    if (existing) ruleId = existing.id;
  }

  try {
    const result = saveDiscountRule({
      ruleId,
      categoryId: input.categoryId,
      percent: input.percent,
      isActive: input.isActive,
      excludedCategoryIds: input.excludedCategoryIds,
    });

    updateTag("catalog");
    updateTag(siteTag(siteId, "catalog"));

    const parts: string[] = [];
    if (input.isActive) {
      parts.push(`${result.changed} varyant fiyatı güncellendi`);
    }
    if (result.restored > 0) {
      parts.push(`${result.restored} varyant eski fiyatına döndü`);
    }
    if (parts.length === 0) {
      parts.push("İndirim kuralında değişiklik yok");
    }

    return {
      ok: true,
      message: `İndirim kuralı kaydedildi. ${parts.join(", ")}.`,
      nonce: crypto.randomUUID(),
      changed: result.changed,
      restored: result.restored,
    };
  } catch (error) {
    return { error: (error as Error).message };
  }
}

function parseProfitRuleInput(formData: FormData): {
  ruleId: number | null;
  categoryId: number | null;
  percent: number;
  isActive: boolean;
  excludedCategoryIds: number[];
} | { error: string } {
  const ruleIdRaw = String(formData.get("ruleId") ?? "").trim();
  const ruleId = ruleIdRaw === "" ? null : Number(ruleIdRaw);
  if (ruleId !== null && (!Number.isInteger(ruleId) || ruleId <= 0)) {
    return { error: "Geçersiz kâr kuralı." };
  }
  if (
    ruleId !== null &&
    !db.prepare("SELECT 1 AS found FROM profit_rules WHERE id = ?").get(ruleId)
  ) {
    return { error: "Kâr kuralı bulunamadı." };
  }

  const categoryRaw = String(formData.get("categoryId") ?? "").trim();
  const categoryId = categoryRaw === "" ? null : Number(categoryRaw);
  if (
    categoryId !== null &&
    (!Number.isInteger(categoryId) || categoryId <= 0)
  ) {
    return { error: "Geçersiz kategori." };
  }
  if (
    categoryId !== null &&
    !db.prepare("SELECT 1 AS found FROM categories WHERE id = ?").get(categoryId)
  ) {
    return { error: "Kategori bulunamadı." };
  }

  const percent = Number(
    String(formData.get("percent") ?? "").trim().replace(",", ".")
  );
  if (!Number.isFinite(percent) || percent <= 0 || percent > 1000) {
    return { error: "Kâr oranı 0 ile %1000 arasında olmalıdır." };
  }

  const excludedCategoryIds: number[] = [];
  const excludedRaw = String(formData.get("excludedCategoryIds") ?? "").trim();
  if (excludedRaw !== "") {
    for (const part of excludedRaw.split(",")) {
      const value = Number(part.trim());
      if (!Number.isInteger(value) || value <= 0) {
        return { error: "Geçersiz hariç tutulan kategori." };
      }
      if (value !== categoryId && !excludedCategoryIds.includes(value)) {
        excludedCategoryIds.push(value);
      }
    }
    if (excludedCategoryIds.length > 0) {
      const placeholders = excludedCategoryIds.map(() => "?").join(", ");
      const found = db
        .prepare(
          `SELECT COUNT(*) AS count FROM categories WHERE id IN (${placeholders})`
        )
        .get(...excludedCategoryIds) as { count: number };
      if (found.count !== excludedCategoryIds.length) {
        return { error: "Hariç tutulan kategori bulunamadı." };
      }
    }
  }

  return {
    ruleId,
    categoryId,
    percent,
    isActive: formData.get("isActive") === "on",
    excludedCategoryIds,
  };
}

export async function saveProfitRuleAction(
  _prevState: DiscountActionState,
  formData: FormData
): Promise<DiscountActionState> {
  await requireAdmin();
  const siteId = await getAdminSiteId();

  const input = parseProfitRuleInput(formData);
  if ("error" in input) return { error: input.error };

  // Aynı kapsamda ikinci kural açılmasın: varsa mevcut kuralı güncelle.
  let ruleId = input.ruleId;
  if (ruleId === null) {
    const existing =
      input.categoryId === null
        ? (db
            .prepare(
              "SELECT id FROM profit_rules WHERE category_id IS NULL ORDER BY id LIMIT 1"
            )
            .get() as { id: number } | undefined)
        : (db
            .prepare(
              "SELECT id FROM profit_rules WHERE category_id = ? ORDER BY id LIMIT 1"
            )
            .get(input.categoryId) as { id: number } | undefined);
    if (existing) ruleId = existing.id;
  }

  try {
    const result = saveProfitRule({
      ruleId,
      categoryId: input.categoryId,
      percent: input.percent,
      isActive: input.isActive,
      excludedCategoryIds: input.excludedCategoryIds,
    });

    updateTag("catalog");
    updateTag(siteTag(siteId, "catalog"));

    const parts: string[] = [];
    if (input.isActive) {
      parts.push(`${result.changed} varyant fiyatı güncellendi`);
    }
    if (result.restored > 0) {
      parts.push(`${result.restored} varyant eski fiyatına döndü`);
    }
    if (parts.length === 0) {
      parts.push("Kâr kuralında değişiklik yok");
    }

    return {
      ok: true,
      message: `Kâr kuralı kaydedildi. ${parts.join(", ")}.`,
      nonce: crypto.randomUUID(),
      changed: result.changed,
      restored: result.restored,
    };
  } catch (error) {
    return { error: (error as Error).message };
  }
}

export async function deleteProfitRuleAction(
  _prevState: DiscountActionState,
  formData: FormData
): Promise<DiscountActionState> {
  await requireAdmin();
  const siteId = await getAdminSiteId();

  const ruleId = Number(formData.get("ruleId"));
  if (!Number.isInteger(ruleId) || ruleId <= 0) {
    return { error: "Geçersiz kâr kuralı." };
  }

  try {
    const result = deleteProfitRule(ruleId);

    updateTag("catalog");
    updateTag(siteTag(siteId, "catalog"));

    return {
      ok: true,
      message: `Kâr kuralı silindi; ${result.restored} varyant eski fiyatına döndü.`,
      nonce: crypto.randomUUID(),
      restored: result.restored,
    };
  } catch (error) {
    return { error: (error as Error).message };
  }
}

export async function deleteDiscountRuleAction(
  _prevState: DiscountActionState,
  formData: FormData
): Promise<DiscountActionState> {
  await requireAdmin();
  const siteId = await getAdminSiteId();

  const ruleId = Number(formData.get("ruleId"));
  if (!Number.isInteger(ruleId) || ruleId <= 0) {
    return { error: "Geçersiz indirim kuralı." };
  }

  try {
    const result = deleteDiscountRule(ruleId);

    updateTag("catalog");
    updateTag(siteTag(siteId, "catalog"));

    const message = `İndirim kuralı silindi; ${result.restored} varyant eski fiyatına döndü.${
      result.reapplied > 0
        ? ` ${result.reapplied} varyanta kalan kurallar yeniden uygulandı.`
        : ""
    }`;

    return {
      ok: true,
      message,
      nonce: crypto.randomUUID(),
      restored: result.restored,
      reapplied: result.reapplied,
    };
  } catch (error) {
    return { error: (error as Error).message };
  }
}
