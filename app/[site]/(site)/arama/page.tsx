import { Suspense } from "react";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { CatalogHeading } from "@/components/catalog/catalog-chrome";
import { GridColumnsToggle } from "@/components/catalog/grid-columns-toggle";
import { InfiniteProductGrid } from "@/components/catalog/infinite-product-grid";
import { Pagination } from "@/components/catalog/pagination";
import { ProductGrid, type GridColumns } from "@/components/catalog/product-card";
import { getProductListSettings, searchProducts } from "@/lib/queries";
import { PRODUCT_GRID_COLS_COOKIE } from "@/lib/product-list-settings";

export const metadata: Metadata = {
  title: "Ürün Ara",
  description:
    "Ürün adı, ürün kodu veya etiketlerle kurumsal promosyon ürünlerini arayın.",
  // Arama sonuçları incelenmeyecek kadar ince/kopya içerik; ürün linkleri
  // takip edilmeye devam etsin.
  robots: { index: false, follow: true },
  alternates: { canonical: "/arama" },
};

function SearchSkeleton() {
  return (
    <div className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
      {Array.from({ length: 8 }).map((_, index) => (
        <div
          className="aspect-[3/4] animate-pulse rounded-sm border border-line bg-surface/60"
          key={index}
        />
      ))}
    </div>
  );
}

async function SearchContent({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; sayfa?: string }>;
}) {
  const query = await searchParams;
  const q = typeof query.q === "string" ? query.q : "";
  const settings = await getProductListSettings();
  const page =
    settings.mode === "infinite"
      ? 1
      : Number(query.sayfa ?? "1") || 1;
  const cookieStore = await cookies();
  const columns: GridColumns =
    cookieStore.get(PRODUCT_GRID_COLS_COOKIE)?.value === "5" ? 5 : 4;
  const results = await searchProducts(q, {
    page,
    pageSize: settings.pageSize,
  });
  const searching = q.trim().length >= 2;
  const infinite = settings.mode === "infinite";

  return (
    <div>
      <CatalogHeading
        aside={searching ? <GridColumnsToggle columns={columns} /> : undefined}
        eyebrow="Arama"
        meta={
          searching
            ? infinite
              ? `${results.total} sonuç`
              : `${results.total} sonuç · sayfa ${String(results.page).padStart(2, "0")}`
            : "en az 2 karakter"
        }
        title={searching ? `\u201C${q.trim()}\u201D` : "Ürün Ara"}
      />

      {searching ? (
        <>
          <div className="mt-8">
            {infinite ? (
              <InfiniteProductGrid
                columns={columns}
                initialProducts={results.items}
                key={`search-${q.trim()}`}
                list="search"
                pageSize={settings.pageSize}
                q={q.trim()}
                total={results.total}
              />
            ) : (
              <ProductGrid columns={columns} products={results.items} />
            )}
          </div>
          {!infinite ? (
            <Pagination
              basePath="/arama"
              page={results.page}
              pageSize={results.pageSize}
              query={{ q }}
              total={results.total}
            />
          ) : null}
        </>
      ) : (
        <p className="mt-8 max-w-lg text-sm leading-7 text-ink-muted">
          Ürün adı, ürün kodu veya etiketlerle arayabilirsiniz. En az 2 karakter
          girin.
        </p>
      )}
    </div>
  );
}

export default function SearchPage(props: PageProps<"/[site]/arama">) {
  return (
    <div className="mx-auto w-full max-w-7xl flex-1 px-4 py-10 sm:py-14">
      <Suspense fallback={<SearchSkeleton />}>
        <SearchContent searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}
