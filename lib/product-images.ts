import { db } from "./db";
import { parseImages } from "./format";
import { isProductImageUrl } from "./image-urls";
import { deleteProductImage } from "./uploads";

export function isImageReferenced(url: string): boolean {
  if (!isProductImageUrl(url)) return false;
  const row = db
    .prepare(
      `SELECT 1 AS found FROM variants WHERE instr(images, ?) > 0
       UNION ALL
       SELECT 1 AS found FROM products WHERE instr(images, ?) > 0
       LIMIT 1`
    )
    .get(url, url);
  return Boolean(row);
}

export async function deleteUnreferencedProductImages(
  urls: string[]
): Promise<void> {
  const unique = [...new Set(urls)].filter(isProductImageUrl);
  if (unique.length === 0) return;

  const findReference = db.prepare(
    `SELECT 1 AS found FROM variants WHERE instr(images, ?) > 0
     UNION ALL
     SELECT 1 AS found FROM products WHERE instr(images, ?) > 0
     LIMIT 1`
  );
  for (const url of unique) {
    if (findReference.get(url, url)) continue;
    await deleteProductImage(url);
  }
}

// Ürünün yerel görsel yollarını kayıtlardan çıkarıp diskten silinecek listeyi döndürür.
export function detachProductLocalImages(productId: number): string[] {
  const product = db
    .prepare("SELECT images FROM products WHERE id = ?")
    .get(productId) as { images: string | null } | undefined;
  if (!product) return [];

  const localImages: string[] = [];
  const stripLocal = (raw: string | null): string | null => {
    const images = parseImages(raw);
    const local = images.filter(isProductImageUrl);
    if (local.length === 0) return null;
    localImages.push(...local);
    return JSON.stringify(images.filter((url) => !isProductImageUrl(url)));
  };

  const productImages = stripLocal(product.images);
  if (productImages !== null) {
    db.prepare("UPDATE products SET images = ? WHERE id = ?").run(
      productImages,
      productId
    );
  }

  const variants = db
    .prepare("SELECT id, images FROM variants WHERE product_id = ?")
    .all(productId) as { id: number; images: string | null }[];
  const updateVariant = db.prepare(
    "UPDATE variants SET images = ? WHERE id = ?"
  );
  for (const variant of variants) {
    const images = stripLocal(variant.images);
    if (images !== null) updateVariant.run(images, variant.id);
  }

  return localImages;
}
