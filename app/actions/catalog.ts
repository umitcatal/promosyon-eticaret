"use server";

import { updateTag } from "next/cache";
import type { AdminActionState } from "@/app/actions/admin";
import { requireAdmin } from "@/lib/auth";
import { siteTag } from "@/lib/cache-tags";
import {
  removeCatalogPdf,
  generateCatalogPdf,
} from "@/lib/catalog-generation";
import {
  fetchCatalogProductOptions,
  loadCatalogSections,
  type CatalogLoadResult,
  type CatalogProductOption,
} from "@/lib/catalog-products";
import {
  createCatalog,
  deleteCatalogRow,
  getCatalogRow,
  hashCatalogToken,
  newCatalogToken,
  saveCatalogDraft,
  setCatalogAccessPolicy,
  type CatalogAccessPolicy,
} from "@/lib/catalog-store";
import { normalizeCatalogConfig, type CatalogConfig } from "@/lib/catalog-types";
import { getSiteBaseUrl } from "@/lib/sites";
import { getAdminSiteId } from "@/lib/site-request";

export type CatalogActionState = AdminActionState & {
  catalogId?: number;
  url?: string;
  shareUrl?: string;
  token?: string;
};

function parseCatalogId(raw: FormDataEntryValue | null): number | null {
  const value = String(raw ?? "").trim();
  if (value === "") return null;
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

function parseTitle(raw: FormDataEntryValue | null): string | null {
  const title = String(raw ?? "").trim().slice(0, 200);
  return title === "" ? null : title;
}

function parseConfig(raw: FormDataEntryValue | null): CatalogConfig | null {
  try {
    return normalizeCatalogConfig(JSON.parse(String(raw ?? "{}")));
  } catch {
    return null;
  }
}

function ownedCatalog(siteId: number, id: number) {
  return getCatalogRow(siteId, id);
}

export async function saveCatalogDraftAction(
  _prevState: CatalogActionState,
  formData: FormData
): Promise<CatalogActionState> {
  await requireAdmin();
  const siteId = await getAdminSiteId();

  const title = parseTitle(formData.get("title"));
  if (title === null) return { error: "Katalog başlığı zorunludur." };
  const config = parseConfig(formData.get("configJson"));
  if (config === null) return { error: "Katalog ayarları okunamadı." };

  const catalogId = parseCatalogId(formData.get("catalogId"));
  if (catalogId !== null && !ownedCatalog(siteId, catalogId)) {
    return { error: "Katalog bulunamadı." };
  }

  try {
    const id =
      catalogId === null
        ? createCatalog(siteId, title, config)
        : (saveCatalogDraft(siteId, catalogId, title, config), catalogId);

    updateTag("catalog");
    updateTag(siteTag(siteId, "catalog"));

    return {
      ok: true,
      message: "Taslak kaydedildi.",
      catalogId: id,
      nonce: crypto.randomUUID(),
    };
  } catch (error) {
    return { error: (error as Error).message };
  }
}

export async function generateCatalogAction(
  _prevState: CatalogActionState,
  formData: FormData
): Promise<CatalogActionState> {
  await requireAdmin();
  const siteId = await getAdminSiteId();

  const title = parseTitle(formData.get("title"));
  if (title === null) return { error: "Katalog başlığı zorunludur." };
  const config = parseConfig(formData.get("configJson"));
  if (config === null) return { error: "Katalog ayarları okunamadı." };

  let catalogId = parseCatalogId(formData.get("catalogId"));
  if (catalogId !== null && !ownedCatalog(siteId, catalogId)) {
    return { error: "Katalog bulunamadı." };
  }

  try {
    if (catalogId === null) {
      catalogId = createCatalog(siteId, title, config);
    } else {
      saveCatalogDraft(siteId, catalogId, title, config);
    }

    const { size, url } = await generateCatalogPdf(siteId, catalogId);

    updateTag("catalog");
    updateTag(siteTag(siteId, "catalog"));

    return {
      ok: true,
      message: `Katalog oluşturuldu (${Math.max(1, Math.round(size / 1024))} KB).`,
      catalogId,
      url,
      nonce: crypto.randomUUID(),
    };
  } catch (error) {
    return { error: (error as Error).message };
  }
}

export async function deleteCatalogAction(
  _prevState: CatalogActionState,
  formData: FormData
): Promise<CatalogActionState> {
  await requireAdmin();
  const siteId = await getAdminSiteId();

  const catalogId = parseCatalogId(formData.get("catalogId"));
  if (catalogId === null) return { error: "Geçersiz katalog." };
  const row = ownedCatalog(siteId, catalogId);
  if (!row) return { error: "Katalog bulunamadı." };

  try {
    deleteCatalogRow(siteId, catalogId);
    await removeCatalogPdf(row);

    updateTag("catalog");
    updateTag(siteTag(siteId, "catalog"));

    return {
      ok: true,
      message: "Katalog silindi.",
      nonce: crypto.randomUUID(),
    };
  } catch (error) {
    return { error: (error as Error).message };
  }
}

export async function setCatalogAccessAction(
  _prevState: CatalogActionState,
  formData: FormData
): Promise<CatalogActionState> {
  await requireAdmin();
  const siteId = await getAdminSiteId();

  const catalogId = parseCatalogId(formData.get("catalogId"));
  if (catalogId === null) return { error: "Geçersiz katalog." };
  const row = ownedCatalog(siteId, catalogId);
  if (!row) return { error: "Katalog bulunamadı." };

  const policyRaw = String(formData.get("policy") ?? "");
  const policy: CatalogAccessPolicy =
    policyRaw === "token" ? "token" : "public";

  let tokenHash: string | null = null;
  let tokenExpiresAt: string | null = null;
  let plainToken: string | undefined;

  if (policy === "token") {
    const rotate = formData.get("rotateToken") === "on";
    if (rotate || !row.token_hash) {
      plainToken = newCatalogToken();
      tokenHash = hashCatalogToken(plainToken);
    } else {
      tokenHash = row.token_hash;
    }

    const daysRaw = String(formData.get("expiryDays") ?? "").trim();
    if (daysRaw !== "") {
      const days = Number(daysRaw);
      if (!Number.isInteger(days) || days < 1 || days > 3650) {
        return { error: "Geçerlilik süresi 1-3650 gün arasında olmalıdır." };
      }
      tokenExpiresAt = new Date(Date.now() + days * 86_400_000).toISOString();
    }
  }

  try {
    setCatalogAccessPolicy(siteId, catalogId, {
      policy,
      tokenHash,
      tokenExpiresAt,
    });

    const base = getSiteBaseUrl(siteId);
    const path = `/uploads/catalogs/${row.uuid}.pdf`;
    const shareUrl =
      policy === "token" && plainToken
        ? `${base}${path}?token=${plainToken}`
        : `${base}${path}`;

    updateTag("catalog");
    updateTag(siteTag(siteId, "catalog"));

    return {
      ok: true,
      message:
        policy === "token"
          ? "Erişim token ile korunuyor."
          : "Katalog herkese açık.",
      shareUrl,
      token: plainToken,
      nonce: crypto.randomUUID(),
    };
  } catch (error) {
    return { error: (error as Error).message };
  }
}

export async function fetchCatalogSectionsAction(
  config: unknown
): Promise<CatalogLoadResult> {
  await requireAdmin();
  const siteId = await getAdminSiteId();
  const normalized = normalizeCatalogConfig(config);
  return loadCatalogSections(siteId, normalized);
}

export async function fetchCatalogProductOptionsAction(): Promise<
  CatalogProductOption[]
> {
  await requireAdmin();
  const siteId = await getAdminSiteId();
  return fetchCatalogProductOptions(siteId);
}
