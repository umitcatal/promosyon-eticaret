import "./env";
import { db } from "../lib/db";
import { parseImages } from "../lib/format";
import { isProductImageUrl } from "../lib/image-urls";
import { deleteProductImage, mirrorProductImages } from "../lib/uploads";

type ProductRow = { id: number; name: string; images: string | null };
type VariantRow = { id: number; images: string | null };

function remoteImageCount(lists: string[][]): number {
  return lists.flat().filter((url) => !isProductImageUrl(url)).length;
}

async function main() {
  const products = db
    .prepare(
      `SELECT id, name, images FROM products
       WHERE source = 'manual' AND deleted_at IS NULL
       ORDER BY id`
    )
    .all() as ProductRow[];

  console.log(`Manuel ürünler taranıyor: ${products.length} ürün`);

  const selectVariants = db.prepare(
    "SELECT id, images FROM variants WHERE product_id = ? AND source = 'manual' ORDER BY id"
  );
  const updateProduct = db.prepare(
    "UPDATE products SET images = ?, updated_at = datetime('now') WHERE id = ?"
  );
  const updateVariant = db.prepare(
    "UPDATE variants SET images = ?, updated_at = datetime('now') WHERE id = ?"
  );

  let updatedProducts = 0;
  let updatedVariants = 0;
  let downloaded = 0;
  let skipped = 0;
  const failures: string[] = [];

  for (const product of products) {
    const productImages = parseImages(product.images);
    const variants = selectVariants.all(product.id) as VariantRow[];
    const lists = [
      productImages,
      ...variants.map((variant) => parseImages(variant.images)),
    ];

    if (remoteImageCount(lists) === 0) {
      skipped += 1;
      continue;
    }

    let mirrored: string[][];
    try {
      mirrored = await mirrorProductImages(lists);
    } catch (error) {
      failures.push(`#${product.id} ${product.name}: ${(error as Error).message}`);
      continue;
    }

    const inputUrls = new Set(lists.flat());
    const createdImages = [...new Set(mirrored.flat())].filter(
      (url) => !inputUrls.has(url)
    );

    try {
      db.transaction(() => {
        if (
          JSON.stringify(mirrored[0]) !== JSON.stringify(productImages)
        ) {
          updateProduct.run(JSON.stringify(mirrored[0]), product.id);
          updatedProducts += 1;
        }
        variants.forEach((variant, index) => {
          const nextImages = mirrored[index + 1];
          if (
            JSON.stringify(nextImages) !==
            JSON.stringify(parseImages(variant.images))
          ) {
            updateVariant.run(JSON.stringify(nextImages), variant.id);
            updatedVariants += 1;
          }
        });
      }).immediate();
    } catch (error) {
      await Promise.all(createdImages.map((url) => deleteProductImage(url)));
      failures.push(`#${product.id} ${product.name}: ${(error as Error).message}`);
      continue;
    }

    downloaded += createdImages.length;
    console.log(
      `#${product.id} ${product.name}: ${createdImages.length} görsel indirildi.`
    );
  }

  console.log(
    `Tamamlandı. ${products.length} ürün tarandı, ${updatedProducts} ürün ve ` +
      `${updatedVariants} varyant güncellendi, ${downloaded} görsel sunucuya ` +
      `indirildi, ${skipped} ürün atlandı (uzak görsel yok).`
  );

  if (failures.length > 0) {
    console.error(`${failures.length} üründe hata:`);
    for (const failure of failures) console.error(`- ${failure}`);
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error("Görsel indirme hatası:", error);
  process.exit(1);
});
