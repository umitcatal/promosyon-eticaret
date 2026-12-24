"use server";

import { refresh, updateTag } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import {
  GOOGLE_TAG_SETTING_KEY,
  parseGoogleTagId,
} from "@/lib/analytics";
import { db, setSetting } from "@/lib/db";
import {
  applyDiscountAfterManualWrite,
  recomputeDiscountsForProductIds,
  collectCategorySubtreeIds,
  resolveManualEntryPrice,
  type ManualPriceSnapshot,
  type ManualWriteEntry,
} from "@/lib/discounts";
import { CATALOG_SETTING_KEY, isCatalogExternalUrl, type CatalogSettings } from "@/lib/catalog";
import { readCatalogSettings } from "@/lib/catalog-settings";
import {
  getCategorySiteContent,
  saveCategorySiteContent,
} from "@/lib/category-site-content";
import { CatalogUploadError, deleteCatalogFile, finishCatalogUpload } from "@/lib/catalog-uploads";
import { parseImages } from "@/lib/format";
import { isProductImageUrl } from "@/lib/image-urls";
import {
  MAIL_SETTINGS_KEY,
  getMailSettings,
  sendTestMail,
  type MailSettings,
} from "@/lib/mail";
import { nextManualId } from "@/lib/manual-products";
import { ORDER_STATUSES } from "@/lib/orders";
import { deleteUnreferencedProductImages } from "@/lib/product-images";
import {
  normalizeProductAffixSettings,
  PRODUCT_AFFIX_SETTING_KEY,
} from "@/lib/product-affix";
import {
  MAX_PRODUCT_PAGE_SIZE,
  MIN_PRODUCT_PAGE_SIZE,
  PRODUCT_LIST_SETTINGS_KEY,
} from "@/lib/product-list-settings";
import { saveProductDescriptionOverride } from "@/lib/product-descriptions";
import { saveProductSiteVisibility } from "@/lib/product-visibility";
import {
  saveProductSeoOverride,
  type ProductSeoFields,
} from "@/lib/product-seo";
import {
  parseProductImageInput,
  parseVariantsPayload,
} from "@/lib/product-input";
import { normalizePhoneNumber } from "@/lib/quote";
import {
  DEFAULT_SLIDER_EFFECT,
  DEFAULT_SLIDER_OVERLAY,
  isSliderEffect,
  isSliderOverlay,
  isSliderSpeed,
  isSliderTransition,
  SLIDER_SETTINGS_KEY,
} from "@/lib/slider-effects";
import {
  CONTACT_ADDRESS_SETTING_KEY,
  CONTACT_LANDLINE_SETTING_KEY,
  QUOTE_EMAIL_SETTING_KEY,
  QUOTE_PHONE_SETTING_KEY,
} from "@/lib/quote-contact";
import { syncCatalog, syncStock } from "@/lib/sync";
import {
  DEFAULT_SEARCH_HINTS,
  SEARCH_PLACEHOLDER_SETTING_KEY,
  parseSearchHintsText,
} from "@/lib/search-placeholder";
import { siteTag } from "@/lib/cache-tags";
import { getAdminSiteId } from "@/lib/site-request";
import { upsertProductNote } from "@/lib/catalog-store";
import { slugify } from "@/lib/slug";
import {
  LOGO_WIDTH_FOOTER_KEY,
  LOGO_WIDTH_HEADER_KEY,
  LOGO_WIDTH_MAX,
  LOGO_WIDTH_MIN,
  MAIL_SIGNATURE_BANNER_KEY,
  getSiteIdentity,
  getSiteSetting,
  setSiteSetting,
} from "@/lib/site-settings";
import { VAT_RATE_SETTING_KEY, VAT_RATES } from "@/lib/vat";
import {
  formatWhatsAppNumber,
  normalizeWhatsAppNumber,
  WHATSAPP_ENABLED_SETTING_KEY,
  WHATSAPP_NUMBER_SETTING_KEY,
  WHATSAPP_TITLE_SETTING_KEY,
  WHATSAPP_WELCOME_SETTING_KEY,
} from "@/lib/whatsapp";
import {
  deleteCategoryImage,
  deleteLogoImage,
  deleteProductImage,
  deleteSignatureImage,
  deleteSliderImage,
  mirrorProductImages,
  saveCategoryImage,
  saveLogoImage,
  saveSignatureImage,
  saveSliderImage,
} from "@/lib/uploads";

export type AdminActionState = {
  ok?: boolean;
  message?: string;
  error?: string;
  nonce?: string;
};

function parsePrice(raw: FormDataEntryValue | null): number | null {
  const value = String(raw ?? "")
    .trim()
    .replace(",", ".");
  if (value === "") return null;
  const price = Number(value);
  if (!Number.isFinite(price) || price < 0) {
    throw new Error("Geçersiz fiyat değeri");
  }
  return price;
}

function parseMeta(raw: FormDataEntryValue | null): string | null {
  const value = String(raw ?? "").trim();
  return value === "" ? null : value;
}

function parseTriState(raw: FormDataEntryValue | null): boolean | null {
  const value = String(raw ?? "").trim();
  if (value === "") return null;
  return value === "on";
}

function saveCatalogNote(formData: FormData, siteId: number, productId: number): void {
  if (!formData.has("catalogNote")) return;
  upsertProductNote(
    siteId,
    productId,
    String(formData.get("catalogNote") ?? "")
  );
}

export async function syncCatalogAction(): Promise<AdminActionState> {
  await requireAdmin();
  try {
    const result = await syncCatalog();
    updateTag("catalog");
    const sourceLabel =
      result.source === "api"
        ? `API'den çekildi ve "${result.xmlPath}" dosyasına yazıldı`
        : `API'ye ulaşılamadı, "${result.xmlPath}" dosyası kullanıldı`;
    const priceLabel =
      result.priceUpdated > 0 ? `, ${result.priceUpdated} fiyat` : "";
    const codeLabel =
      result.codeTransfers > 0
        ? `, ${result.codeTransfers} kod çakışması giderildi`
        : "";
    const imageLabel =
      result.categoryImages > 0
        ? `, ${result.categoryImages} kategori görseli eklendi`
        : "";
    return {
      ok: true,
      message: `${sourceLabel}: ${result.products} ürün, ${result.variants} varyant${priceLabel}${codeLabel}${imageLabel} güncellendi (${(result.durationMs / 1000).toFixed(1)} sn).`,
    };
  } catch (error) {
    return { error: (error as Error).message };
  }
}

export async function syncStockAction(): Promise<AdminActionState> {
  await requireAdmin();
  try {
    const result = await syncStock();
    updateTag("catalog");
    const sourceLabel =
      result.source === "api"
        ? `API'den çekildi ve "${result.xmlPath}" dosyasına yazıldı`
        : `API'ye ulaşılamadı, "${result.xmlPath}" dosyası kullanıldı`;
    const missingLabel =
      result.missingStock > 0
        ? `, ${result.missingStock} varyantta XML'de stok bilgisi yok`
        : "";
    return {
      ok: true,
      message: `${sourceLabel}: ${result.updated} varyantın stoğu güncellendi${missingLabel} (${(result.durationMs / 1000).toFixed(1)} sn).`,
    };
  } catch (error) {
    return { error: (error as Error).message };
  }
}

export async function updateProductAction(
  _prevState: AdminActionState,
  formData: FormData
): Promise<AdminActionState> {
  await requireAdmin();

  const siteId = await getAdminSiteId();
  const productId = Number(formData.get("productId"));
  if (!Number.isInteger(productId) || productId <= 0) {
    return { error: "Geçersiz ürün" };
  }

  const product = db
    .prepare(
      `SELECT id, source, description, meta_title, meta_description,
              is_featured, is_hidden, images
       FROM products WHERE id = ? AND deleted_at IS NULL`
    )
    .get(productId) as
    | {
        id: number;
        source: string;
        description: string | null;
        meta_title: string | null;
        meta_description: string | null;
        is_featured: number;
        is_hidden: number;
        images: string | null;
      }
    | undefined;
  if (!product) {
    return { error: "Ürün bulunamadı." };
  }

  const description = String(formData.get("description") ?? "").trim() || null;
  const isFeatured = formData.get("isFeatured") === "on" ? 1 : 0;
  const isHidden = formData.get("isHidden") === "on" ? 1 : 0;

  const siteVisibilitySubmitted =
    formData.get("siteHidden") !== null &&
    formData.get("siteFeatured") !== null;
  let siteHidden = parseTriState(formData.get("siteHidden"));
  if (siteHidden === (isHidden === 1)) siteHidden = null;
  let siteFeatured = parseTriState(formData.get("siteFeatured"));
  if (siteFeatured === (isFeatured === 1)) siteFeatured = null;
  const seo: ProductSeoFields = {
    meta_title: parseMeta(formData.get("metaTitle")),
    meta_description: parseMeta(formData.get("metaDescription")),
  };
  const canonicalSeo: ProductSeoFields = {
    meta_title: product.meta_title,
    meta_description: product.meta_description,
  };

  if (product.source === "manual") {
    return updateManualProduct({
      siteId,
      productId,
      description,
      canonicalDescription: product.description,
      seo,
      canonicalSeo,
      formData,
      isFeatured,
      isHidden,
      saveSiteVisibility: siteVisibilitySubmitted,
      siteHidden,
      siteFeatured,
    });
  }

  const variants = db
    .prepare("SELECT id, images FROM variants WHERE product_id = ?")
    .all(productId) as { id: number; images: string | null }[];

  const primaryImageRaw = formData.get("primaryImage");
  const primaryImage =
    primaryImageRaw === null ? undefined : String(primaryImageRaw).trim() || null;
  if (primaryImage) {
    const availableImages = new Set<string>([
      ...parseImages(product.images),
      ...variants.flatMap((variant) => parseImages(variant.images)),
    ]);
    if (!availableImages.has(primaryImage)) {
      return { error: "Seçilen ana görsel ürün görselleri arasında bulunamadı." };
    }
  }

  try {
    const run = db.transaction(() => {
      db.prepare(
        `UPDATE products
         SET is_featured = ?, is_hidden = ?, updated_at = datetime('now')
         WHERE id = ?`
      ).run(isFeatured, isHidden, productId);
      if (primaryImage !== undefined) {
        db.prepare(
          "UPDATE products SET primary_image = ? WHERE id = ?"
        ).run(primaryImage, productId);
      }

      saveProductDescriptionOverride(
        siteId,
        productId,
        description,
        product.description
      );
      saveProductSeoOverride(siteId, productId, seo, canonicalSeo);
      saveCatalogNote(formData, siteId, productId);
      if (siteVisibilitySubmitted) {
        saveProductSiteVisibility(
          siteId,
          productId,
          siteHidden,
          siteFeatured
        );
      }

      const updateVariant = db.prepare(
        `UPDATE variants
         SET price = ?, price_source = ?, price_updated_at = datetime('now'),
             is_hidden = ?, updated_at = datetime('now')
         WHERE id = ?`
      );
      const readVariantPrice = db.prepare(
        "SELECT price, source_price, base_price FROM variants WHERE id = ?"
      );
      const priceEntries: ManualWriteEntry[] = [];
      for (const variant of variants) {
        const submittedPrice = parsePrice(formData.get(`price_${variant.id}`));
        const hidden = formData.get(`hidden_${variant.id}`) === "on" ? 1 : 0;
        const before = readVariantPrice.get(variant.id) as
          | ManualPriceSnapshot
          | undefined;
        const price = resolveManualEntryPrice(submittedPrice, before);
        updateVariant.run(
          price,
          price === null ? null : "manual",
          hidden,
          variant.id
        );
        priceEntries.push({
          variantId: variant.id,
          price,
          oldPrice: before?.price ?? null,
        });
      }
      applyDiscountAfterManualWrite(priceEntries);
    });
    run();
  } catch (error) {
    return { error: (error as Error).message };
  }

  updateTag("catalog");
  updateTag(siteTag(siteId, "catalog"));
  return { ok: true, message: "Ürün ve varyantlar güncellendi." };
}

async function updateManualProduct({
  siteId,
  productId,
  description,
  canonicalDescription,
  seo,
  canonicalSeo,
  formData,
  isFeatured,
  isHidden,
  saveSiteVisibility,
  siteHidden,
  siteFeatured,
}: {
  siteId: number;
  productId: number;
  description: string | null;
  canonicalDescription: string | null;
  seo: ProductSeoFields;
  canonicalSeo: ProductSeoFields;
  formData: FormData;
  isFeatured: number;
  isHidden: number;
  saveSiteVisibility: boolean;
  siteHidden: boolean | null;
  siteFeatured: boolean | null;
}): Promise<AdminActionState> {
  const name = String(formData.get("name") ?? "").trim();
  if (!name) return { error: "Ürün adı zorunludur." };

  const code = String(formData.get("code") ?? "").trim();
  if (!code) return { error: "Ürün kodu zorunludur." };

  const tags = String(formData.get("tags") ?? "").trim() || null;

  const categoryRaw = String(formData.get("categoryId") ?? "").trim();
  const categoryId = categoryRaw === "" ? null : Number(categoryRaw);
  if (categoryId !== null && (!Number.isInteger(categoryId) || categoryId <= 0)) {
    return { error: "Geçersiz kategori." };
  }
  if (
    categoryId !== null &&
    !db.prepare("SELECT 1 AS found FROM categories WHERE id = ?").get(categoryId)
  ) {
    return { error: "Kategori bulunamadı." };
  }

  const imageResult = parseProductImageInput(formData.get("imageUrls"));
  if (!imageResult.ok) return { error: imageResult.error };

  const variantResult = parseVariantsPayload(formData.get("variants"));
  if (!variantResult.ok) return { error: variantResult.error };
  const variants = variantResult.value;

  const existingProduct = db
    .prepare("SELECT images FROM products WHERE id = ?")
    .get(productId) as { images: string | null };

  const existingRows = db
    .prepare(
      "SELECT id, images FROM variants WHERE product_id = ? AND source = 'manual' ORDER BY id"
    )
    .all(productId) as { id: number; images: string }[];
  const existingIds = new Set(existingRows.map((row) => row.id));
  for (const variant of variants) {
    if (variant.id !== undefined && !existingIds.has(variant.id)) {
      return { error: "Varyant bu ürüne ait değil." };
    }
  }

  const codeOwner = db
    .prepare("SELECT id FROM products WHERE code = ? AND id <> ?")
    .get(code, productId);
  if (codeOwner) {
    return { error: `"${code}" kodu başka bir üründe kullanılıyor.` };
  }

  const inputImages = new Set([
    ...imageResult.value,
    ...variants.flatMap((variant) => variant.images),
  ]);
  let productImages: string[];
  try {
    const mirrored = await mirrorProductImages([
      imageResult.value,
      ...variants.map((variant) => variant.images),
    ]);
    productImages = mirrored[0];
    variants.forEach((variant, index) => {
      variant.images = mirrored[index + 1];
    });
  } catch (error) {
    return { error: (error as Error).message };
  }
  const createdImages = [
    ...productImages,
    ...variants.flatMap((variant) => variant.images),
  ].filter((url) => !inputImages.has(url));

  try {
    db.transaction(() => {
      db.prepare(
        `UPDATE products
         SET name = ?, code = ?, tags = ?, category_id = ?,
             is_featured = ?, is_hidden = ?, images = ?,
             updated_at = datetime('now')
         WHERE id = ? AND source = 'manual'`
      ).run(
        name,
        code,
        tags,
        categoryId,
        isFeatured,
        isHidden,
        JSON.stringify(productImages),
        productId
      );

      saveProductDescriptionOverride(
        siteId,
        productId,
        description,
        canonicalDescription
      );
      saveProductSeoOverride(siteId, productId, seo, canonicalSeo);
      saveCatalogNote(formData, siteId, productId);
      if (saveSiteVisibility) {
        saveProductSiteVisibility(
          siteId,
          productId,
          siteHidden,
          siteFeatured
        );
      }

      let nextId = nextManualId("variants");
      const updateVariant = db.prepare(
        `UPDATE variants
         SET attr_name = ?, images = ?, price = ?, stock = ?, is_hidden = ?,
             price_source = ?,
             price_updated_at = CASE WHEN ? IS NULL THEN NULL ELSE datetime('now') END,
             updated_at = datetime('now')
         WHERE id = ? AND product_id = ? AND source = 'manual'`
      );
      const insertVariant = db.prepare(
        `INSERT INTO variants
           (id, product_id, attr_group, attr_name, images, price, net_price,
            discount, stock, price_updated_at, price_source, is_hidden, active,
            source, updated_at)
         VALUES (?, ?, NULL, ?, ?, ?, NULL, NULL, ?,
                 CASE WHEN ? IS NULL THEN NULL ELSE datetime('now') END,
                 ?, ?, 1, 'manual', datetime('now'))`
      );

      const kept = new Set<number>();
      const readVariantPrice = db.prepare(
        "SELECT price, source_price, base_price FROM variants WHERE id = ?"
      );
      const priceEntries: ManualWriteEntry[] = [];
      for (const variant of variants) {
        const priceSource = variant.price === null ? null : "manual";
        if (variant.id !== undefined && existingIds.has(variant.id)) {
          kept.add(variant.id);
          const before = readVariantPrice.get(variant.id) as
            | ManualPriceSnapshot
            | undefined;
          const price = resolveManualEntryPrice(variant.price, before);
          updateVariant.run(
            variant.name,
            JSON.stringify(variant.images),
            price,
            variant.stock,
            variant.isHidden ? 1 : 0,
            price === null ? null : priceSource,
            price,
            variant.id,
            productId
          );
          priceEntries.push({
            variantId: variant.id,
            price,
            oldPrice: before?.price ?? null,
          });
        } else {
          insertVariant.run(
            nextId++,
            productId,
            variant.name,
            JSON.stringify(variant.images),
            variant.price,
            variant.stock,
            variant.price,
            priceSource,
            variant.isHidden ? 1 : 0
          );
          priceEntries.push({
            variantId: nextId - 1,
            price: variant.price,
            oldPrice: null,
          });
        }
      }
      applyDiscountAfterManualWrite(priceEntries);

      const removeVariant = db.prepare(
        "DELETE FROM variants WHERE id = ? AND product_id = ? AND source = 'manual'"
      );
      for (const row of existingRows) {
        if (!kept.has(row.id)) removeVariant.run(row.id, productId);
      }
    }).immediate();
  } catch (error) {
    await Promise.all(createdImages.map((url) => deleteProductImage(url)));
    return { error: (error as Error).message };
  }

  const usedImages = new Set([
    ...productImages,
    ...variants.flatMap((variant) => variant.images),
  ]);
  const removedImages = [
    ...parseImages(existingProduct.images),
    ...existingRows.flatMap((row) => parseImages(row.images)),
  ].filter((url) => isProductImageUrl(url) && !usedImages.has(url));
  await deleteUnreferencedProductImages(removedImages);

  updateTag("catalog");
  updateTag(siteTag(siteId, "catalog"));
  return {
    ok: true,
    message: "Ürün ve varyantlar güncellendi.",
    nonce: crypto.randomUUID(),
  };
}

export async function updateCategoryAction(
  _prevState: AdminActionState,
  formData: FormData
): Promise<AdminActionState> {
  await requireAdmin();
  const siteId = await getAdminSiteId();
  const categoryId = Number(formData.get("categoryId"));
  if (!Number.isInteger(categoryId) || categoryId <= 0) {
    return { error: "Geçersiz kategori." };
  }

  const existing = db
    .prepare(
      "SELECT image_url, name, slug, parent_id FROM categories WHERE id = ?"
    )
    .get(categoryId) as
    | {
        image_url: string | null;
        name: string;
        slug: string;
        parent_id: number | null;
      }
    | undefined;
  if (!existing) {
    return { error: "Kategori bulunamadı." };
  }

  const name =
    formData.get("name") === null
      ? existing.name
      : String(formData.get("name")).trim();
  if (!name) return { error: "Kategori adı zorunludur." };

  const parentRaw = formData.get("parentId");
  let parentId = existing.parent_id;
  if (parentRaw !== null) {
    const value = String(parentRaw).trim();
    parentId = value === "" ? null : Number(value);
    if (parentId !== null && (!Number.isInteger(parentId) || parentId <= 0)) {
      return { error: "Geçersiz üst kategori." };
    }
  }

  if (parentId !== null) {
    if (parentId === categoryId) {
      return { error: "Kategori kendi altına taşınamaz." };
    }
    if (
      !db.prepare("SELECT 1 AS found FROM categories WHERE id = ?").get(parentId)
    ) {
      return { error: "Üst kategori bulunamadı." };
    }
    const isDescendant = db
      .prepare(
        `WITH RECURSIVE descendants(id) AS (
           SELECT id FROM categories WHERE parent_id = ?
           UNION ALL
           SELECT c.id FROM categories c JOIN descendants d ON c.parent_id = d.id
         )
         SELECT 1 AS found FROM descendants WHERE id = ?`
      )
      .get(categoryId, parentId);
    if (isDescendant) {
      return { error: "Kategori kendi alt kategorisinin altına taşınamaz." };
    }
  }

  const slugRaw = formData.get("slug");
  let slug = existing.slug;
  if (slugRaw !== null && String(slugRaw).trim() !== "") {
    slug = slugify(String(slugRaw));
    if (!slug) return { error: "Geçersiz adres (slug) değeri." };
  }

  const slugConflict = db
    .prepare(
      "SELECT 1 AS found FROM categories WHERE parent_id IS ? AND slug = ? AND id != ?"
    )
    .get(parentId, slug, categoryId);
  if (slugConflict) {
    return {
      error:
        "Bu üst kategori altında aynı adres (slug) ile başka bir kategori var. Lütfen adresi değiştirin.",
    };
  }

  const sortOrder = Number(formData.get("sortOrder") ?? 0) || 0;
  const active = formData.get("active") === "on" ? 1 : 0;
  const showOnHome = formData.get("showOnHome") === "on" ? 1 : 0;
  const metaTitle = parseMeta(formData.get("metaTitle"));
  const metaDescription = parseMeta(formData.get("metaDescription"));
  const removeImage = formData.get("removeImage") === "on";
  const file = formData.get("image");

  let newImage: string | null = null;
  let newSiteImage: string | null = null;

  try {
    if (file instanceof File && file.size > 0) {
      newImage = await saveCategoryImage(file);
    }

    const imageUrl = newImage ?? (removeImage ? null : existing.image_url);

    db.prepare(
      `UPDATE categories
       SET name = ?, parent_id = ?, slug = ?, image_url = ?, sort_order = ?,
           active = ?, show_on_home = ?, meta_title = ?, meta_description = ?
       WHERE id = ?`
    ).run(
      name,
      parentId,
      slug,
      imageUrl,
      sortOrder,
      active,
      showOnHome,
      metaTitle,
      metaDescription,
      categoryId
    );

    if (parentId !== existing.parent_id) {
      const subtreeIds = collectCategorySubtreeIds(categoryId);
      const productRows = db
        .prepare(
          `SELECT id FROM products
           WHERE category_id IN (${subtreeIds.map(() => "?").join(", ")})`
        )
        .all(...subtreeIds) as { id: number }[];
      recomputeDiscountsForProductIds(
        productRows.map((row) => row.id)
      );
    }

    if (existing.image_url && existing.image_url !== imageUrl) {
      await deleteCategoryImage(existing.image_url);
    }

    if (formData.get("siteName") !== null) {
      const existingSiteContent = getCategorySiteContent(siteId, categoryId);
      let siteImage = existingSiteContent?.image_url ?? null;
      const siteFile = formData.get("siteImage");
      if (siteFile instanceof File && siteFile.size > 0) {
        newSiteImage = await saveCategoryImage(siteFile);
        siteImage = newSiteImage;
      } else if (formData.get("siteRemoveImage") === "on") {
        siteImage = null;
      }

      const siteSortRaw = String(formData.get("siteSortOrder") ?? "").trim();
      const siteSortOrder =
        siteSortRaw === "" ? null : Number(siteSortRaw) || 0;
      const siteShowOnHomeRaw = String(
        formData.get("siteShowOnHome") ?? ""
      ).trim();

      saveCategorySiteContent(siteId, categoryId, {
        name: parseMeta(formData.get("siteName")),
        description: parseMeta(formData.get("siteDescription")),
        imageUrl: siteImage,
        metaTitle: parseMeta(formData.get("siteMetaTitle")),
        metaDescription: parseMeta(formData.get("siteMetaDescription")),
        sortOrder: siteSortOrder,
        showOnHome:
          siteShowOnHomeRaw === ""
            ? null
            : siteShowOnHomeRaw === "on",
      });

      if (
        existingSiteContent?.image_url &&
        existingSiteContent.image_url !== siteImage
      ) {
        await deleteCategoryImage(existingSiteContent.image_url);
      }
    }

    updateTag("catalog");
    updateTag(siteTag(siteId, "catalog"));
    return {
      ok: true,
      message: "Kategori güncellendi.",
      nonce: crypto.randomUUID(),
    };
  } catch (error) {
    if (newImage) await deleteCategoryImage(newImage);
    if (newSiteImage) await deleteCategoryImage(newSiteImage);
    return { error: (error as Error).message };
  }
}

export async function updateCategoryBulkAction(
  _prevState: AdminActionState,
  formData: FormData
): Promise<AdminActionState> {
  await requireAdmin();
  const siteId = await getAdminSiteId();

  const raw = formData.get("updates");
  if (typeof raw !== "string" || raw.trim() === "") {
    return { error: "Güncellenecek kategori bulunamadı." };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { error: "Geçersiz veri gönderildi." };
  }
  if (!Array.isArray(parsed) || parsed.length === 0) {
    return { error: "Güncellenecek kategori bulunamadı." };
  }

  const updates: { id: number; sortOrder: number; showOnHome: number }[] = [];
  for (const item of parsed) {
    const record = item as {
      id?: unknown;
      sortOrder?: unknown;
      showOnHome?: unknown;
    } | null;
    const id = Number(record?.id);
    if (!Number.isInteger(id) || id <= 0) {
      return { error: "Geçersiz kategori gönderildi." };
    }
    const sortOrder = Number(record?.sortOrder ?? 0) || 0;
    if (!Number.isFinite(sortOrder)) {
      return { error: "Geçersiz sıra değeri gönderildi." };
    }
    updates.push({
      id,
      sortOrder,
      showOnHome: record?.showOnHome === true ? 1 : 0,
    });
  }

  try {
    const run = db.transaction(() => {
      const update = db.prepare(
        "UPDATE categories SET sort_order = ?, show_on_home = ? WHERE id = ?"
      );
      for (const updateRow of updates) {
        update.run(updateRow.sortOrder, updateRow.showOnHome, updateRow.id);
      }
    });
    run();
  } catch (error) {
    return { error: (error as Error).message };
  }

  updateTag("catalog");
  updateTag(siteTag(siteId, "catalog"));
  return {
    ok: true,
    message: `${updates.length} kategori güncellendi.`,
    nonce: crypto.randomUUID(),
  };
}

export async function saveSliderAction(
  _prevState: AdminActionState,
  formData: FormData
): Promise<AdminActionState> {
  await requireAdmin();
  const siteId = await getAdminSiteId();

  const id = Number(formData.get("sliderId") ?? 0);
  const title = String(formData.get("title") ?? "").trim() || null;
  const subtitle = String(formData.get("subtitle") ?? "").trim() || null;
  const link = String(formData.get("link") ?? "").trim() || null;
  const rawEffect = formData.get("effect");
  const rawOverlay = formData.get("overlay");
  const file = formData.get("image");

  try {
    const existing =
      id > 0
        ? (db
            .prepare(
              "SELECT image_url, active, effect, overlay FROM slider WHERE site_id = ? AND id = ?"
            )
            .get(siteId, id) as
            | {
                image_url: string;
                active: number;
                effect: string;
                overlay: string;
              }
            | undefined)
        : undefined;
    if (id > 0 && !existing) {
      return { error: "Slider bulunamadı." };
    }

    const effect = isSliderEffect(rawEffect)
      ? rawEffect
      : isSliderEffect(existing?.effect)
        ? existing.effect
        : DEFAULT_SLIDER_EFFECT;
    const overlay = isSliderOverlay(rawOverlay)
      ? rawOverlay
      : isSliderOverlay(existing?.overlay)
        ? existing.overlay
        : DEFAULT_SLIDER_OVERLAY;

    const active = formData.has("active")
      ? formData.get("active") === "on"
        ? 1
        : 0
      : (existing?.active ?? 1);

    const hasNewImage = file instanceof File && file.size > 0;
    const imageUrl = hasNewImage
      ? await saveSliderImage(file)
      : existing?.image_url;

    if (!imageUrl) {
      return { error: "Lütfen bir görsel yükleyin." };
    }

    if (id > 0) {
      db.prepare(
        `UPDATE slider SET image_url = ?, title = ?, subtitle = ?, link = ?, effect = ?, overlay = ?, active = ?
         WHERE id = ? AND site_id = ?`
      ).run(imageUrl, title, subtitle, link, effect, overlay, active, id, siteId);
    } else {
      const { next } = db
        .prepare(
          "SELECT COALESCE(MAX(sort_order), -1) + 1 AS next FROM slider WHERE site_id = ?"
        )
        .get(siteId) as { next: number };
      db.prepare(
        `INSERT INTO slider (site_id, image_url, title, subtitle, link, effect, overlay, sort_order, active)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        siteId,
        imageUrl,
        title,
        subtitle,
        link,
        effect,
        overlay,
        next,
        active
      );
    }

    if (existing && hasNewImage && existing.image_url !== imageUrl) {
      await deleteSliderImage(existing.image_url);
    }

    updateTag("slider");
    updateTag(siteTag(siteId, "slider"));
    return {
      ok: true,
      message: id > 0 ? "Slider güncellendi." : "Slider eklendi.",
      nonce: crypto.randomUUID(),
    };
  } catch (error) {
    return { error: (error as Error).message };
  }
}

export async function saveSliderSettingsAction(
  _prevState: AdminActionState,
  formData: FormData
): Promise<AdminActionState> {
  await requireAdmin();
  const siteId = await getAdminSiteId();
  const transition = formData.get("transition");
  const speed = formData.get("speed");

  if (!isSliderTransition(transition)) {
    return { error: "Geçerli bir geçiş efekti seçin." };
  }
  if (!isSliderSpeed(speed)) {
    return { error: "Geçerli bir hız seçin." };
  }

  setSiteSetting(
    siteId,
    SLIDER_SETTINGS_KEY,
    JSON.stringify({ transition, speed })
  );
  updateTag("slider");
  updateTag(siteTag(siteId, "slider"));

  return {
    ok: true,
    message: "Slider geçiş ayarları güncellendi.",
    nonce: crypto.randomUUID(),
  };
}

export async function toggleSliderActiveAction(
  sliderId: number,
  active: boolean
): Promise<void> {
  await requireAdmin();
  const siteId = await getAdminSiteId();
  if (!Number.isInteger(sliderId) || sliderId <= 0) return;
  db.prepare(
    "UPDATE slider SET active = ? WHERE id = ? AND site_id = ?"
  ).run(active ? 1 : 0, sliderId, siteId);
  updateTag("slider");
  updateTag(siteTag(siteId, "slider"));
}

export async function reorderSlidesAction(sliderIds: number[]): Promise<void> {
  await requireAdmin();
  const siteId = await getAdminSiteId();
  if (
    !Array.isArray(sliderIds) ||
    sliderIds.length === 0 ||
    sliderIds.some((id) => !Number.isInteger(id) || id <= 0) ||
    new Set(sliderIds).size !== sliderIds.length
  ) {
    return;
  }

  const update = db.prepare(
    "UPDATE slider SET sort_order = ? WHERE id = ? AND site_id = ?"
  );
  db.transaction(() => {
    sliderIds.forEach((id, index) => update.run(index, id, siteId));
  })();
  updateTag("slider");
  updateTag(siteTag(siteId, "slider"));
}

export async function deleteSliderAction(formData: FormData): Promise<void> {
  await requireAdmin();
  const siteId = await getAdminSiteId();
  const id = Number(formData.get("sliderId"));
  if (!Number.isInteger(id) || id <= 0) return;

  const row = db
    .prepare("SELECT image_url FROM slider WHERE site_id = ? AND id = ?")
    .get(siteId, id) as { image_url: string } | undefined;
  if (!row) return;
  db.prepare("DELETE FROM slider WHERE site_id = ? AND id = ?").run(siteId, id);
  await deleteSliderImage(row.image_url);
  updateTag("slider");
  updateTag(siteTag(siteId, "slider"));
}

export async function updateOrderStatusAction(
  formData: FormData
): Promise<void> {
  await requireAdmin();
  const siteId = await getAdminSiteId();
  const orderId = Number(formData.get("orderId"));
  const status = String(formData.get("status") ?? "");
  if (!Number.isInteger(orderId) || orderId <= 0) return;
  if (!ORDER_STATUSES.some((option) => option.value === status)) return;

  const carrierRaw = String(formData.get("carrierId") ?? "").trim();
  let carrierId: number | null = null;
  if (carrierRaw) {
    carrierId = Number(carrierRaw);
    if (!Number.isInteger(carrierId) || carrierId <= 0) return;
    const carrier = db
      .prepare(
        "SELECT id FROM shipping_companies WHERE id = ? AND site_id = ?"
      )
      .get(carrierId, siteId);
    if (!carrier) return;
  }

  const trackingNo =
    String(formData.get("trackingNo") ?? "").trim().slice(0, 100) || null;

  let trackingUrl: string | null = null;
  const trackingUrlRaw = String(formData.get("trackingUrl") ?? "").trim();
  if (trackingUrlRaw) {
    try {
      const parsed = new URL(trackingUrlRaw);
      if (parsed.protocol === "https:" || parsed.protocol === "http:") {
        trackingUrl = parsed.toString().slice(0, 500);
      }
    } catch {
      // Geçersiz URL sessizce atılır; diğer alanlar yine de kaydedilir.
    }
  }

  db.prepare(
    `UPDATE orders
     SET status = ?, carrier_id = ?, tracking_no = ?, tracking_url = ?,
         updated_at = datetime('now')
     WHERE id = ? AND site_id = ?`
  ).run(status, carrierId, trackingNo, trackingUrl, orderId, siteId);
  refresh();
}

export type ShippingCompanyActionState = {
  error?: string;
  created?: string;
  nonce?: string;
};

export async function createShippingCompanyAction(
  _prevState: ShippingCompanyActionState,
  formData: FormData
): Promise<ShippingCompanyActionState> {
  await requireAdmin();
  const siteId = await getAdminSiteId();
  const nonce = crypto.randomUUID();
  const name = String(formData.get("name") ?? "").trim().slice(0, 100);
  if (!name) return { error: "Firma adı boş olamaz.", nonce };

  const duplicate = db
    .prepare(
      "SELECT id FROM shipping_companies WHERE site_id = ? AND name = ? COLLATE NOCASE"
    )
    .get(siteId, name);
  if (duplicate) return { error: "Bu firma zaten kayıtlı.", nonce };

  db.prepare(
    "INSERT INTO shipping_companies (site_id, name) VALUES (?, ?)"
  ).run(siteId, name);
  refresh();
  return { created: name, nonce };
}

export async function deleteShippingCompanyAction(
  formData: FormData
): Promise<void> {
  await requireAdmin();
  const siteId = await getAdminSiteId();
  const id = Number(formData.get("id"));
  if (!Number.isInteger(id) || id <= 0) return;

  db.prepare(
    "DELETE FROM shipping_companies WHERE id = ? AND site_id = ?"
  ).run(id, siteId);
  refresh();
}

export async function updateUserRoleAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const userId = Number(formData.get("userId"));
  const role = String(formData.get("role") ?? "");
  if (!Number.isInteger(userId) || userId <= 0) return;
  if (role !== "admin" && role !== "customer") return;
  if (userId === admin.id && role !== "admin") return;

  db.prepare("UPDATE users SET role = ? WHERE id = ?").run(role, userId);
  refresh();
}

export async function saveSettingsAction(
  _prevState: AdminActionState,
  formData: FormData
): Promise<AdminActionState> {
  await requireAdmin();
  const priceXmlUrl = String(formData.get("priceXmlUrl") ?? "").trim();
  setSetting("price_xml_url", priceXmlUrl);
  return { ok: true, message: "Ayarlar kaydedildi." };
}

export async function saveVatRateAction(
  _prevState: AdminActionState,
  formData: FormData
): Promise<AdminActionState> {
  await requireAdmin();
  const raw = String(formData.get("vatRate") ?? "")
    .trim()
    .replace(",", ".");
  const rate = raw === "" ? Number.NaN : Number(raw);
  if (!VAT_RATES.includes(rate as (typeof VAT_RATES)[number])) {
    return { error: "Geçerli bir KDV oranı seçin." };
  }
  setSetting(VAT_RATE_SETTING_KEY, String(rate));
  return { ok: true, message: `KDV oranı %${rate} olarak kaydedildi.` };
}

export async function saveGoogleTagAction(
  _prevState: AdminActionState,
  formData: FormData
): Promise<AdminActionState> {
  await requireAdmin();
  const siteId = await getAdminSiteId();
  const raw = String(formData.get("googleTagId") ?? "").trim();

  if (!raw) {
    setSiteSetting(siteId, GOOGLE_TAG_SETTING_KEY, "");
    updateTag("settings");
    updateTag(siteTag(siteId, "settings"));
    return { ok: true, message: "Google Analytics etiketi kaldırıldı." };
  }

  const tag = parseGoogleTagId(raw);
  if (!tag) {
    return {
      error:
        "Geçerli bir GTM (GTM-XXXXXXX) veya GA4 (G-XXXXXXXXXX) kimliği girin.",
    };
  }

  setSiteSetting(siteId, GOOGLE_TAG_SETTING_KEY, tag.id);
  updateTag("settings");
  updateTag(siteTag(siteId, "settings"));
  return { ok: true, message: `${tag.id} kaydedildi.` };
}

export async function saveProductAffixSettingsAction(
  _prevState: AdminActionState,
  formData: FormData
): Promise<AdminActionState> {
  await requireAdmin();
  const siteId = await getAdminSiteId();
  const settings = normalizeProductAffixSettings({
    affix: String(formData.get("productAffix") ?? ""),
    mode: String(formData.get("productAffixMode") ?? ""),
  });

  if (!settings) {
    return {
      error:
        "Geçerli bir ön/son ek girin: 1–12 ASCII harf veya rakam; ön ek veya son ek konumunu seçin.",
    };
  }

  setSiteSetting(siteId, PRODUCT_AFFIX_SETTING_KEY, JSON.stringify(settings));
  updateTag("settings");
  updateTag(siteTag(siteId, "settings"));

  return {
    ok: true,
    message: settings.affix
      ? `Ürün kodu ${settings.mode === "prefix" ? "ön ek" : "son ek"} ayarı kaydedildi.`
      : "Ürün kodu biçimlendirmesi kapatıldı.",
    nonce: crypto.randomUUID(),
  };
}

export async function saveProductListSettingsAction(
  _prevState: AdminActionState,
  formData: FormData
): Promise<AdminActionState> {
  await requireAdmin();
  const siteId = await getAdminSiteId();
  const mode = String(formData.get("mode") ?? "");
  const pageSize = Number(String(formData.get("pageSize") ?? "").trim());

  if (mode !== "pagination" && mode !== "infinite") {
    return { error: "Geçerli bir listeleme modu seçin." };
  }
  if (
    !Number.isInteger(pageSize) ||
    pageSize < MIN_PRODUCT_PAGE_SIZE ||
    pageSize > MAX_PRODUCT_PAGE_SIZE
  ) {
    return {
      error: `Ürün sayısı ${MIN_PRODUCT_PAGE_SIZE}–${MAX_PRODUCT_PAGE_SIZE} arasında bir tam sayı olmalı.`,
    };
  }

  setSiteSetting(
    siteId,
    PRODUCT_LIST_SETTINGS_KEY,
    JSON.stringify({ mode, pageSize })
  );
  updateTag("settings");
  updateTag(siteTag(siteId, "settings"));

  const siteName = getSiteIdentity(siteId).siteName;
  return {
    ok: true,
    message:
      mode === "infinite"
        ? `Sonsuz kaydırma etkinleştirildi; ${siteName} sitesinde her yüklemede ${pageSize} ürün gösterilecek.`
        : `Sayfalama etkinleştirildi; ${siteName} sitesinde her sayfada ${pageSize} ürün gösterilecek.`,
    nonce: crypto.randomUUID(),
  };
}

export async function saveWhatsAppSettingsAction(
  _prevState: AdminActionState,
  formData: FormData
): Promise<AdminActionState> {
  await requireAdmin();
  const siteId = await getAdminSiteId();

  const rawNumber = String(formData.get("whatsappNumber") ?? "").trim();
  const title = String(formData.get("whatsappTitle") ?? "").trim();
  const welcome = String(formData.get("whatsappWelcome") ?? "").trim();
  const enabled = formData.get("whatsappEnabled") === "on";

  const number = rawNumber ? normalizeWhatsAppNumber(rawNumber) : null;
  if (rawNumber && !number) {
    return {
      error:
        "Geçerli bir WhatsApp numarası girin. Ülke koduyla yazın; örnek: 905551234567 veya +90 555 123 45 67.",
    };
  }
  if (enabled && !number) {
    return {
      error:
        "WhatsApp destek hattını açmak için önce geçerli bir telefon numarası girin.",
    };
  }
  if (title.length > 60) {
    return { error: "Başlık en fazla 60 karakter olabilir." };
  }
  if (welcome.length > 1000) {
    return { error: "Karşılama mesajı en fazla 1000 karakter olabilir." };
  }

  setSiteSetting(siteId, WHATSAPP_NUMBER_SETTING_KEY, number ?? "");
  setSiteSetting(siteId, WHATSAPP_TITLE_SETTING_KEY, title);
  setSiteSetting(siteId, WHATSAPP_WELCOME_SETTING_KEY, welcome);
  setSiteSetting(siteId, WHATSAPP_ENABLED_SETTING_KEY, enabled ? "1" : "0");
  updateTag("settings");
  updateTag(siteTag(siteId, "settings"));

  if (!enabled) {
    return {
      ok: true,
      message:
        "WhatsApp destek hattı kapatıldı; site üzerinde gösterilmiyor.",
      nonce: crypto.randomUUID(),
    };
  }

  if (!number) {
    return {
      ok: true,
      message: "WhatsApp destek hattı kapatıldı; sitede gösterilmiyor.",
      nonce: crypto.randomUUID(),
    };
  }

  return {
    ok: true,
    message: `WhatsApp destek hattı ${formatWhatsAppNumber(number)} numarasına yönlendirildi.`,
    nonce: crypto.randomUUID(),
  };
}

export async function saveSearchPlaceholderSettingsAction(
  _prevState: AdminActionState,
  formData: FormData
): Promise<AdminActionState> {
  await requireAdmin();
  const siteId = await getAdminSiteId();

  const enabled = formData.get("searchPlaceholderEnabled") === "on";
  const parsed = parseSearchHintsText(
    String(formData.get("searchPlaceholderHints") ?? "")
  );

  if ("error" in parsed) {
    return { error: parsed.error };
  }
  if (enabled && parsed.hints.length === 0) {
    return {
      error: "Animasyonu açık tutmak için en az bir arama metni girin.",
    };
  }

  const hints = parsed.hints.length ? parsed.hints : [...DEFAULT_SEARCH_HINTS];
  setSiteSetting(
    siteId,
    SEARCH_PLACEHOLDER_SETTING_KEY,
    JSON.stringify({ enabled, hints })
  );
  updateTag("settings");
  updateTag(siteTag(siteId, "settings"));

  return {
    ok: true,
    message: enabled
      ? "Arama kutusu metinleri kaydedildi; animasyon sırayla yazılıp silinerek oynatılacak."
      : "Arama kutusu animasyonu kapatıldı; sabit metin gösterilecek.",
    nonce: crypto.randomUUID(),
  };
}

export async function saveQuoteContactAction(
  _prevState: AdminActionState,
  formData: FormData
): Promise<AdminActionState> {
  await requireAdmin();
  const siteId = await getAdminSiteId();

  const rawPhone = String(formData.get("quotePhone") ?? "").trim();
  const rawLandline = String(formData.get("contactLandline") ?? "").trim();
  const rawEmail = String(formData.get("quoteEmail") ?? "").trim();
  const rawAddress = String(formData.get("contactAddress") ?? "").trim();

  const phone = rawPhone ? normalizePhoneNumber(rawPhone) : null;
  if (rawPhone && !phone) {
    return {
      error:
        "Geçerli bir telefon numarası girin. Örnek: 0212 123 45 67 veya +90 555 123 45 67.",
    };
  }
  const landline = rawLandline ? normalizePhoneNumber(rawLandline) : null;
  if (rawLandline && !landline) {
    return {
      error:
        "Geçerli bir sabit telefon numarası girin. Örnek: 0212 123 45 67.",
    };
  }
  if (rawEmail && !z.email().safeParse(rawEmail).success) {
    return { error: "Geçerli bir e-posta adresi girin." };
  }
  if (rawAddress.length > 500) {
    return { error: "Açık adres en fazla 500 karakter olabilir." };
  }

  setSiteSetting(siteId, QUOTE_PHONE_SETTING_KEY, phone ?? "");
  setSiteSetting(siteId, CONTACT_LANDLINE_SETTING_KEY, landline ?? "");
  setSiteSetting(siteId, QUOTE_EMAIL_SETTING_KEY, rawEmail);
  setSiteSetting(siteId, CONTACT_ADDRESS_SETTING_KEY, rawAddress);
  updateTag("settings");
  updateTag(siteTag(siteId, "settings"));

  return {
    ok: true,
    message: "İletişim bilgileri kaydedildi.",
    nonce: crypto.randomUUID(),
  };
}

export async function saveCatalogSettingsAction(
  formData: FormData
): Promise<AdminActionState & { settings?: CatalogSettings }> {
  const user = await requireAdmin();
  const siteId = await getAdminSiteId();
  const current = readCatalogSettings(siteId);
  const label = String(formData.get("label") ?? "").trim();
  const source = String(formData.get("source") ?? "");
  const url = String(formData.get("url") ?? "").trim();
  const enabled = formData.get("enabled") === "on";
  const uploadId = String(formData.get("uploadId") ?? "");

  if (!label || label.length > 80) return { error: "Katalog metni 1–80 karakter olmalıdır." };
  if (source !== "url" && source !== "file") return { error: "Geçerli bir katalog kaynağı seçin." };
  if (source === "url" && ((url && !isCatalogExternalUrl(url)) || (enabled && !url))) {
    return { error: "http:// veya https:// ile başlayan geçerli bir katalog adresi girin." };
  }
  if (enabled && source === "file" && !uploadId && !current.fileUrl) {
    return { error: "Önce bir PDF katalog yükleyin." };
  }

  let file = { fileUrl: current.fileUrl, fileName: current.fileName };
  if (source === "file" && uploadId) {
    try {
      file = await finishCatalogUpload(uploadId, user.id);
    } catch (error) {
      if (error instanceof CatalogUploadError) return { error: error.message };
      console.error("Katalog kaydedilemedi", error);
      return { error: "PDF kaydedilemedi. Lütfen yeniden yükleyin." };
    }
  }
  const settings: CatalogSettings = {
    enabled, label, source, url, ...file,
    openInNewTab: formData.get("openInNewTab") === "on",
  };
  setSiteSetting(siteId, CATALOG_SETTING_KEY, JSON.stringify(settings));
  updateTag("settings");
  updateTag(siteTag(siteId, "settings"));
  if (current.fileUrl && current.fileUrl !== settings.fileUrl) {
    await deleteCatalogFile(current.fileUrl);
  }
  return { ok: true, message: "Katalog ayarları kaydedildi.", settings };
}

export async function saveLogoAction(
  _prevState: AdminActionState,
  formData: FormData
): Promise<AdminActionState> {
  await requireAdmin();
  const siteId = await getAdminSiteId();
  const current = getSiteSetting(siteId, "logo_url");
  const file = formData.get("logo");

  if (!(file instanceof File) || file.size === 0) {
    return { error: "Lütfen bir logo görseli seçin." };
  }

  try {
    const newImage = await saveLogoImage(file);
    setSiteSetting(siteId, "logo_url", newImage);
    if (current && current !== newImage) await deleteLogoImage(current);
    updateTag("settings");
    updateTag(siteTag(siteId, "settings"));
    return { ok: true, message: "Logo güncellendi.", nonce: crypto.randomUUID() };
  } catch (error) {
    return { error: (error as Error).message };
  }
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export async function removeLogoAction(_formData: FormData): Promise<void> {
  await requireAdmin();
  const siteId = await getAdminSiteId();
  const current = getSiteSetting(siteId, "logo_url");
  setSiteSetting(siteId, "logo_url", "");
  if (current) await deleteLogoImage(current);
  updateTag("settings");
  updateTag(siteTag(siteId, "settings"));
}

function parseLogoWidthInput(
  value: FormDataEntryValue | null
): number | null | "invalid" {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  const parsed = Number(trimmed);
  if (
    !Number.isInteger(parsed) ||
    parsed < LOGO_WIDTH_MIN ||
    parsed > LOGO_WIDTH_MAX
  ) {
    return "invalid";
  }
  return parsed;
}

export async function saveLogoWidthsAction(
  _prevState: AdminActionState,
  formData: FormData
): Promise<AdminActionState> {
  await requireAdmin();
  const siteId = await getAdminSiteId();
  const header = parseLogoWidthInput(formData.get("headerWidth"));
  const footer = parseLogoWidthInput(formData.get("footerWidth"));

  if (header === "invalid" || footer === "invalid") {
    return {
      error: `Logo genişliği ${LOGO_WIDTH_MIN}–${LOGO_WIDTH_MAX} px arasında bir tam sayı olmalıdır.`,
    };
  }

  setSiteSetting(
    siteId,
    LOGO_WIDTH_HEADER_KEY,
    header === null ? "" : String(header)
  );
  setSiteSetting(
    siteId,
    LOGO_WIDTH_FOOTER_KEY,
    footer === null ? "" : String(footer)
  );
  updateTag("settings");
  updateTag(siteTag(siteId, "settings"));
  return {
    ok: true,
    message: "Logo genişlikleri kaydedildi.",
    nonce: crypto.randomUUID(),
  };
}

export async function saveMailSignatureBannerAction(
  _prevState: AdminActionState,
  formData: FormData
): Promise<AdminActionState> {
  await requireAdmin();
  const siteId = await getAdminSiteId();
  const current = getSiteSetting(siteId, MAIL_SIGNATURE_BANNER_KEY);
  const file = formData.get("banner");

  if (!(file instanceof File) || file.size === 0) {
    return { error: "Lütfen bir banner görseli seçin." };
  }

  try {
    const newImage = await saveSignatureImage(file);
    setSiteSetting(siteId, MAIL_SIGNATURE_BANNER_KEY, newImage);
    if (current && current !== newImage) await deleteSignatureImage(current);
    updateTag("settings");
    updateTag(siteTag(siteId, "settings"));
    return {
      ok: true,
      message: "İmza bannerı güncellendi.",
      nonce: crypto.randomUUID(),
    };
  } catch (error) {
    return { error: (error as Error).message };
  }
}

export async function removeMailSignatureBannerAction(
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  _formData: FormData
): Promise<void> {
  await requireAdmin();
  const siteId = await getAdminSiteId();
  const current = getSiteSetting(siteId, MAIL_SIGNATURE_BANNER_KEY);
  setSiteSetting(siteId, MAIL_SIGNATURE_BANNER_KEY, "");
  if (current) await deleteSignatureImage(current);
  updateTag("settings");
  updateTag(siteTag(siteId, "settings"));
}

export async function syncPricesAction(): Promise<AdminActionState> {
  await requireAdmin();
  const { syncPrices } = await import("@/lib/price-sync");
  try {
    const result = await syncPrices();
    updateTag("catalog");
    return {
      ok: true,
      message: `${result.updated} varyantın fiyatı güncellendi.`,
    };
  } catch (error) {
    return { error: (error as Error).message };
  }
}

export async function saveMailSettingsAction(
  _prevState: AdminActionState,
  formData: FormData
): Promise<AdminActionState> {
  await requireAdmin();
  const siteId = await getAdminSiteId();
  const identity = getSiteIdentity(siteId);

  const seen = new Set<string>();
  const recipients: string[] = [];
  for (const part of String(formData.get("recipients") ?? "").split(/[\n,;]+/)) {
    const email = part.trim();
    if (!email) continue;
    const key = email.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      recipients.push(email);
    }
  }
  const parsedRecipients = z.array(z.email()).max(20).safeParse(recipients);
  if (!parsedRecipients.success) {
    return {
      error:
        "Alıcı listesinde geçersiz e-posta adresi var veya 20 adres sınırı aşıldı.",
    };
  }

  const host = String(formData.get("host") ?? "").trim();
  const port = Number(String(formData.get("port") ?? "").trim());
  const secure = formData.get("secure") === "on";
  const user = String(formData.get("user") ?? "").trim();
  const pass = String(formData.get("pass") ?? "").trim();
  const fromName =
    String(formData.get("fromName") ?? "").trim() || identity.siteName;
  const parsedFromAddress = z
    .email()
    .safeParse(String(formData.get("fromAddress") ?? "").trim());

  if (!host) return { error: "SMTP sunucu adresi gerekli." };
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    return { error: "Geçerli bir SMTP portu girin (1-65535)." };
  }
  if (!user) return { error: "SMTP kullanıcı adı gerekli." };
  if (!parsedFromAddress.success) {
    return { error: "Geçerli bir gönderici e-posta adresi girin." };
  }

  const effectivePass = pass || getMailSettings(siteId)?.pass || "";
  if (!effectivePass) return { error: "SMTP şifresi gerekli." };

  const settings: MailSettings = {
    host,
    port,
    secure,
    user,
    pass: effectivePass,
    fromName,
    fromAddress: parsedFromAddress.data,
    recipients: parsedRecipients.data,
  };
  setSiteSetting(siteId, MAIL_SETTINGS_KEY, JSON.stringify(settings));
  return { ok: true, message: "Mail ayarları kaydedildi." };
}

export async function sendTestMailAction(
  _prevState: AdminActionState,
  formData: FormData
): Promise<AdminActionState> {
  await requireAdmin();
  const siteId = await getAdminSiteId();
  const settings = getMailSettings(siteId);
  if (!settings) return { error: "Önce mail ayarlarını kaydedin." };

  const testTo = String(formData.get("testTo") ?? "").trim();
  let targets = settings.recipients;
  if (testTo) {
    const parsed = z.email().safeParse(testTo);
    if (!parsed.success) {
      return { error: "Geçerli bir test e-posta adresi girin." };
    }
    targets = [parsed.data];
  }
  if (targets.length === 0) {
    return {
      error:
        "Alıcı adresi yok. Bir test adresi yazın veya alıcı listesine adres ekleyin.",
    };
  }

  try {
    await sendTestMail(targets.join(", "), siteId);
    return { ok: true, message: `Test maili gönderildi: ${targets.join(", ")}` };
  } catch (error) {
    return {
      error: `Test maili gönderilemedi: ${(error as Error).message}`,
    };
  }
}
