import Link from "next/link";
import { FavoriteButton } from "@/components/favorites/favorite-button";
import { ProductImage } from "@/components/catalog/product-image";
import { PriceLabel } from "@/components/catalog/price-label";
import type { ProductListItem } from "@/lib/types";

const DEFAULT_IMAGE_SIZES = "(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw";
const FIVE_COL_IMAGE_SIZES = "(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 20vw";

export type GridColumns = 4 | 5;

export function productGridClasses(columns: GridColumns): string {
  return columns === 5
    ? "grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5"
    : "grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4";
}

export function productGridSizes(columns: GridColumns): string {
  return columns === 5 ? FIVE_COL_IMAGE_SIZES : DEFAULT_IMAGE_SIZES;
}

export function ProductCard({
  product,
  sizes = DEFAULT_IMAGE_SIZES,
}: {
  product: ProductListItem;
  sizes?: string;
}) {
  return (
    <div className="group relative flex flex-col overflow-hidden rounded-sm border border-line bg-paper transition-colors duration-300 hover:border-ink/35">
      <Link
        className="flex flex-1 flex-col"
        href={`/urun/${product.slug}`}
      >
        <div className="relative aspect-square w-full overflow-hidden bg-surface/50">
          <ProductImage
            alt={product.name}
            className="object-contain p-5 mix-blend-multiply transition-transform duration-500 ease-out group-hover:scale-[1.05]"
            sizes={sizes}
            src={product.image}
          />
          {product.is_featured ? (
            <span className="absolute left-0 top-4 rounded-r-sm bg-ink px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.18em] text-brass-200">
              Öne Çıkan
            </span>
          ) : null}
        </div>
        <div className="flex flex-1 flex-col gap-1 border-t border-line px-4 py-4">
          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink-muted">
            {product.code}
          </p>
          <h3 className="line-clamp-2 min-h-[2.75rem] font-display text-[16px] leading-snug font-semibold text-ink decoration-line-strong decoration-1 underline-offset-4 transition group-hover:underline">
            {product.name}
          </h3>
          <div className="mt-auto pt-3">
            <PriceLabel
              baseMax={product.max_base_price}
              baseMin={product.min_base_price}
              max={product.max_price}
              min={product.min_price}
            />
          </div>
        </div>
      </Link>
      <FavoriteButton
        className="absolute right-2 top-2 z-10"
        productId={product.id}
        size="sm"
      />
    </div>
  );
}

export function ProductGrid({
  columns = 4,
  emptyMessage = "Bu kategoride gösterilecek ürün bulunamadı.",
  products,
}: {
  columns?: GridColumns;
  emptyMessage?: string;
  products: ProductListItem[];
}) {
  if (products.length === 0) {
    return (
      <div className="rounded-sm border border-dashed border-line-strong bg-paper px-6 py-16 text-center">
        <p className="font-display text-lg text-ink-muted">{emptyMessage}</p>
      </div>
    );
  }

  return (
    <div className={productGridClasses(columns)}>
      {products.map((product) => (
        <ProductCard
          key={product.id}
          product={product}
          sizes={productGridSizes(columns)}
        />
      ))}
    </div>
  );
}

export function ProductLedger({ products }: { products: ProductListItem[] }) {
  if (products.length === 0) return null;

  return (
    <ol className="min-w-0 border-t border-line">
      {products.map((product) => (
        <li key={product.id} className="border-b border-line">
          <div className="flex items-center gap-2">
            <Link
              className="group flex min-w-0 flex-1 items-center gap-3 py-4 sm:gap-4"
              href={`/urun/${product.slug}`}
            >
              <span className="relative size-12 shrink-0 overflow-hidden rounded-sm border border-line bg-surface/50 sm:size-14">
                <ProductImage
                  alt={product.name}
                  className="object-contain p-1.5 mix-blend-multiply"
                  fallbackClassName="flex h-full w-full items-center justify-center bg-surface font-display text-base font-semibold text-brass-300"
                  sizes="56px"
                  src={product.image}
                />
              </span>
              <span className="hidden w-24 shrink-0 font-mono text-[10px] uppercase tracking-[0.16em] text-ink-muted sm:block">
                {product.code}
              </span>
              <span className="flex min-w-0 flex-1 flex-col gap-1 sm:flex-row sm:items-center sm:gap-4">
                <span className="min-w-0 truncate font-display text-[15px] font-medium text-ink transition-colors group-hover:text-brand-700">
                  {product.name}
                </span>
                <span className="shrink-0 sm:ml-auto sm:text-right">
                  <PriceLabel
                    baseMax={product.max_base_price}
                    baseMin={product.min_base_price}
                    max={product.max_price}
                    min={product.min_price}
                  />
                </span>
              </span>
            </Link>
            <FavoriteButton
              className="mr-1 shrink-0"
              productId={product.id}
              size="sm"
            />
          </div>
        </li>
      ))}
    </ol>
  );
}
