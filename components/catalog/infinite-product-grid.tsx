"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  ProductCard,
  productGridClasses,
  productGridSizes,
  type GridColumns,
} from "@/components/catalog/product-card";
import type { ProductListItem } from "@/lib/types";

type ProductListKind = "all" | "category" | "collection" | "search";

export function InfiniteProductGrid({
  columns,
  emptyMessage = "Bu kategoride gösterilecek ürün bulunamadı.",
  initialProducts,
  list,
  pageSize,
  q,
  slug,
  sort,
  total,
}: {
  columns: GridColumns;
  emptyMessage?: string;
  initialProducts: ProductListItem[];
  list: ProductListKind;
  pageSize: number;
  q?: string;
  slug?: string;
  sort?: string;
  total: number;
}) {
  const [products, setProducts] = useState(initialProducts);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(total > initialProducts.length);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const inFlight = useRef(false);
  const sentinelRef = useRef<HTMLDivElement>(null);

  const loadMore = useCallback(async () => {
    if (inFlight.current || !hasMore) return;
    inFlight.current = true;
    setLoading(true);
    setFailed(false);

    const params = new URLSearchParams({
      list,
      page: String(page + 1),
      pageSize: String(pageSize),
    });
    if (slug) params.set("slug", slug);
    if (q) params.set("q", q);
    if (sort) params.set("sort", sort);

    try {
      const response = await fetch(`/api/product-list?${params.toString()}`, {
        cache: "no-store",
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = (await response.json()) as {
        items: ProductListItem[];
        total: number;
        page: number;
        hasMore: boolean;
      };
      setProducts((current) => [...current, ...data.items]);
      setPage(data.page);
      setHasMore(data.hasMore);
    } catch {
      setFailed(true);
    } finally {
      inFlight.current = false;
      setLoading(false);
    }
  }, [hasMore, list, page, pageSize, q, slug, sort]);

  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel || !hasMore || failed) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          void loadMore();
        }
      },
      { rootMargin: "600px 0px" }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMore, failed, loadMore]);

  if (products.length === 0) {
    return (
      <div className="rounded-sm border border-dashed border-line-strong bg-paper px-6 py-16 text-center">
        <p className="font-display text-lg text-ink-muted">{emptyMessage}</p>
      </div>
    );
  }

  return (
    <div>
      <div className={productGridClasses(columns)}>
        {products.map((product) => (
          <ProductCard
            key={product.id}
            product={product}
            sizes={productGridSizes(columns)}
          />
        ))}
      </div>

      <div ref={sentinelRef} className="mt-10 flex justify-center">
        {loading ? (
          <span
            aria-label="Yükleniyor"
            className="size-7 animate-spin rounded-full border-2 border-line border-t-ink"
            role="status"
          />
        ) : failed ? (
          <button
            className="rounded-sm border border-line bg-paper px-5 py-2.5 font-mono text-[10px] uppercase tracking-[0.18em] text-ink transition-colors hover:border-ink"
            onClick={() => void loadMore()}
            type="button"
          >
            Yeniden Dene
          </button>
        ) : !hasMore ? (
          <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-ink-muted">
            Tüm ürünler listelendi
          </p>
        ) : null}
      </div>
    </div>
  );
}
