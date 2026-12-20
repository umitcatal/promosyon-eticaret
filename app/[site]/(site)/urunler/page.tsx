import { Suspense } from "react";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { CatalogHeading } from "@/components/catalog/catalog-chrome";
import { CategorySidebar } from "@/components/catalog/category-sidebar";
import { GridColumnsToggle } from "@/components/catalog/grid-columns-toggle";
import { InfiniteProductGrid } from "@/components/catalog/infinite-product-grid";
import { Pagination } from "@/components/catalog/pagination";
import { ProductGrid, type GridColumns } from "@/components/catalog/product-card";
import { SortSelect } from "@/components/catalog/sort-select";
import { getAllProducts, getCategorySidebarTree, getProductListSettings } from "@/lib/queries";
import { PRODUCT_GRID_COLS_COOKIE } from "@/lib/product-list-settings";
import { openGraphBase } from "@/lib/seo";
import { getCurrentSiteId } from "@/lib/site-context";
import { getSiteIdentity } from "@/lib/site-settings";
import { getSiteBaseUrl } from "@/lib/sites";

export async function generateMetadata(): Promise<Metadata> {
  const siteId = await getCurrentSiteId();
  const identity = getSiteIdentity(siteId);
  const baseUrl = getSiteBaseUrl(siteId);
  const description =
    "Kurumsal promosyon ürünlerinin tamamına göz atın. Toplu alım ve logo baskı için teklif alın.";

  return {
    title: "Tüm Ürünler",
    description,
    alternates: { canonical: "/urunler" },
    openGraph: {
      ...openGraphBase(baseUrl, identity),
      url: "/urunler",
      title: "Tüm Ürünler",
      description,
    },
  };
}

function ProductsSkeleton() {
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

async function AllProductsContent({
  searchParams,
}: {
  searchParams: Promise<{ sayfa?: string; sirala?: string }>;
}) {
  const query = await searchParams;
  const settings = await getProductListSettings();
  const page =
    settings.mode === "infinite"
      ? 1
      : Number(query.sayfa ?? "1") || 1;
  const sort = query.sirala ?? "newest";
  const cookieStore = await cookies();
  const columns: GridColumns =
    cookieStore.get(PRODUCT_GRID_COLS_COOKIE)?.value === "5" ? 5 : 4;
  const products = await getAllProducts({
    page,
    sort,
    pageSize: settings.pageSize,
  });
  const infinite = settings.mode === "infinite";

  const paginationQuery: Record<string, string> = {};
  if (sort !== "newest") paginationQuery.sirala = sort;

  return (
    <div>
      <CatalogHeading
        aside={
          <>
            <SortSelect value={sort} />
            <GridColumnsToggle columns={columns} />
          </>
        }
        eyebrow="Katalog"
        meta={
          infinite
            ? `${products.total} ürün`
            : `${products.total} ürün · sayfa ${String(products.page).padStart(2, "0")}`
        }
        title="Tüm Ürünler"
      />

      <div className="mt-8">
        {infinite ? (
          <InfiniteProductGrid
            columns={columns}
            initialProducts={products.items}
            key={`all-${sort}`}
            list="all"
            pageSize={settings.pageSize}
            sort={sort === "newest" ? undefined : sort}
            total={products.total}
          />
        ) : (
          <ProductGrid columns={columns} products={products.items} />
        )}
      </div>

      {!infinite ? (
        <Pagination
          basePath="/urunler"
          page={products.page}
          pageSize={products.pageSize}
          query={paginationQuery}
          total={products.total}
        />
      ) : null}
    </div>
  );
}

export default async function AllProductsPage(props: PageProps<"/[site]/urunler">) {
  const sidebar = await getCategorySidebarTree();

  return (
    <div className="mx-auto w-full max-w-7xl flex-1 px-4 py-10 sm:py-14">
      <div className="lg:grid lg:grid-cols-[15rem_minmax(0,1fr)] lg:items-start lg:gap-10 xl:grid-cols-[16.5rem_minmax(0,1fr)] xl:gap-12">
        <CategorySidebar
          activeSlug={null}
          nodes={sidebar.nodes}
          total={sidebar.total}
        />
        <div className="min-w-0">
          <Suspense fallback={<ProductsSkeleton />}>
            <AllProductsContent searchParams={props.searchParams} />
          </Suspense>
        </div>
      </div>
    </div>
  );
}
