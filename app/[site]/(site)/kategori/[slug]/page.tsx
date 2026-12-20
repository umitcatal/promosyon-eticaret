import { notFound } from "next/navigation";
import { Suspense } from "react";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import {
  Breadcrumb,
  CatalogHeading,
  type Crumb,
} from "@/components/catalog/catalog-chrome";
import { CategorySidebar } from "@/components/catalog/category-sidebar";
import { GridColumnsToggle } from "@/components/catalog/grid-columns-toggle";
import { InfiniteProductGrid } from "@/components/catalog/infinite-product-grid";
import { Pagination } from "@/components/catalog/pagination";
import { ProductGrid, type GridColumns } from "@/components/catalog/product-card";
import { SortSelect } from "@/components/catalog/sort-select";
import {
  getCategoryBySlug,
  getCategorySidebarTree,
  getProductListSettings,
  getProductsByCategorySlug,
} from "@/lib/queries";
import { PRODUCT_GRID_COLS_COOKIE } from "@/lib/product-list-settings";
import type { Category } from "@/lib/types";
import { absoluteImages, isSafeSlug, openGraphBase } from "@/lib/seo";
import { getCurrentSiteId } from "@/lib/site-context";
import { getSiteIdentity } from "@/lib/site-settings";
import { getSiteBaseUrl } from "@/lib/sites";

export async function generateMetadata({
  params,
}: PageProps<"/[site]/kategori/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const data = await getCategoryBySlug(slug);
  // Partial Prerender static shell'i 200 ile gönderdiği için notFound() durum
  // kodunu değiştiremiyor; soft-404'ün indekslenmesini meta ile engelliyoruz.
  if (!data) {
    return {
      title: "Kategori bulunamadı",
      robots: { index: false, follow: true },
    };
  }

  const siteId = await getCurrentSiteId();
  const identity = getSiteIdentity(siteId);
  const baseUrl = getSiteBaseUrl(siteId);
  const baseOg = openGraphBase(baseUrl, identity);
  const products = await getProductsByCategorySlug(slug, {});
  const hasProducts = (products?.total ?? 0) > 0;

  const { category } = data;
  const title = category.meta_title || `${category.name} Ürünleri`;
  const description =
    category.meta_description ||
    `${category.name} kategorisindeki kurumsal promosyon ürünleri. Toplu alım ve logo baskı için teklif alın.`;
  const canonical = isSafeSlug(slug) ? `/kategori/${slug}` : undefined;
  const images = absoluteImages(baseUrl, category.image_url);

  return {
    title,
    description,
    robots: hasProducts ? undefined : { index: false, follow: true },
    alternates: canonical ? { canonical } : undefined,
    openGraph: {
      ...baseOg,
      title,
      description,
      url: canonical,
      images: images.length > 0 ? images : baseOg.images,
    },
  };
}

type SearchParams = { sayfa?: string; sirala?: string };

function CategorySkeleton() {
  return (
    <div>
      <div className="h-3 w-56 animate-pulse rounded-sm bg-surface" />
      <div className="mt-5 h-10 w-72 animate-pulse rounded-sm bg-surface" />
      <div className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
        {Array.from({ length: 8 }).map((_, index) => (
          <div
            className="aspect-[3/4] animate-pulse rounded-sm border border-line bg-surface/60"
            key={index}
          />
        ))}
      </div>
    </div>
  );
}

function CategoryPageSkeleton() {
  return (
    <div>
      <div className="h-3 w-64 animate-pulse rounded-sm bg-surface" />
      <div className="mt-7 lg:grid lg:grid-cols-[15rem_minmax(0,1fr)] lg:items-start lg:gap-10 xl:grid-cols-[16.5rem_minmax(0,1fr)] xl:gap-12">
        <div className="mb-8 border-b-2 border-line pb-3 lg:mb-0">
          <div className="h-3 w-32 animate-pulse rounded-sm bg-surface" />
        </div>
        <div className="min-w-0">
          <CategorySkeleton />
        </div>
      </div>
    </div>
  );
}

async function CategoryContent({
  category,
  parent,
  searchParams,
}: {
  category: Category & { description: string | null };
  parent: Category | null;
  searchParams: Promise<SearchParams>;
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
  const products = await getProductsByCategorySlug(category.slug, {
    page,
    sort,
    pageSize: settings.pageSize,
  });
  if (!products) notFound();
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
        eyebrow={parent ? parent.name : "Koleksiyon"}
        meta={
          infinite
            ? `${products.total} ürün`
            : `${products.total} ürün · sayfa ${String(products.page).padStart(2, "0")}`
        }
        title={category.name}
      />

      {category.description ? (
        <p className="mt-6 max-w-3xl text-sm leading-7 text-ink-muted">
          {category.description}
        </p>
      ) : null}

      <div className="mt-8">
        {infinite ? (
          <InfiniteProductGrid
            columns={columns}
            initialProducts={products.items}
            key={`category-${category.slug}-${sort}`}
            list="category"
            pageSize={settings.pageSize}
            slug={category.slug}
            sort={sort === "newest" ? undefined : sort}
            total={products.total}
          />
        ) : (
          <ProductGrid columns={columns} products={products.items} />
        )}
      </div>

      {!infinite ? (
        <Pagination
          basePath={`/kategori/${category.slug}`}
          page={products.page}
          pageSize={products.pageSize}
          query={paginationQuery}
          total={products.total}
        />
      ) : null}
    </div>
  );
}

async function CategoryPageContent({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<SearchParams>;
}) {
  const { slug } = await params;
  const [data, sidebar] = await Promise.all([
    getCategoryBySlug(slug),
    getCategorySidebarTree(),
  ]);
  if (!data) notFound();

  const { category, parent } = data;
  const crumbs: Crumb[] = [
    { href: "/", label: "Ana Sayfa" },
    ...(parent ? [{ href: `/kategori/${parent.slug}`, label: parent.name }] : []),
    { label: category.name },
  ];

  return (
    <>
      <Breadcrumb items={crumbs} />

      <div className="mt-7 lg:grid lg:grid-cols-[15rem_minmax(0,1fr)] lg:items-start lg:gap-10 xl:grid-cols-[16.5rem_minmax(0,1fr)] xl:gap-12">
        <CategorySidebar
          activeSlug={category.slug}
          nodes={sidebar.nodes}
          total={sidebar.total}
        />
        <div className="min-w-0">
          <Suspense fallback={<CategorySkeleton />}>
            <CategoryContent
              category={category}
              parent={parent}
              searchParams={searchParams}
            />
          </Suspense>
        </div>
      </div>
    </>
  );
}

export default function CategoryPage(
  props: PageProps<"/[site]/kategori/[slug]">
) {
  return (
    <div className="mx-auto w-full max-w-7xl flex-1 px-4 py-10 sm:py-14">
      <Suspense fallback={<CategoryPageSkeleton />}>
        <CategoryPageContent
          params={props.params}
          searchParams={props.searchParams}
        />
      </Suspense>
    </div>
  );
}
