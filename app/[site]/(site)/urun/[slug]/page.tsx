import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import type { Metadata } from "next";
import { Breadcrumb, type Crumb } from "@/components/catalog/catalog-chrome";
import { JsonLd } from "@/components/seo/json-ld";
import {
  ProductDetail,
  type ProductDetailVariant,
} from "@/components/catalog/product-detail";
import { RecentlyViewedSlider } from "@/components/catalog/recently-viewed-slider";
import { RecentlyViewedTracker } from "@/components/catalog/recently-viewed-tracker";
import { SimilarProducts } from "@/components/catalog/similar-products";
import { WhatsAppShareButton } from "@/components/catalog/whatsapp-share-button";
import { FavoriteButton } from "@/components/favorites/favorite-button";
import {
  descriptionToText,
  formatDataUpdateTimestamp,
  parseImages,
  parseSqliteDate,
} from "@/lib/format";
import { DEFAULT_CAROUSEL_STYLE } from "@/lib/home-widgets";
import { resolveMinQuantities } from "@/lib/min-quantities";
import { getProductBySlug, getQuoteContact, getWhatsAppSupport } from "@/lib/queries";
import { RECENTLY_VIEWED_MAX_ITEMS } from "@/lib/recently-viewed";
import {
  absoluteImages,
  absoluteUrl,
  formatProductMetaDescription,
  isSafeSlug,
  openGraphBase,
} from "@/lib/seo";
import { getCurrentSiteId } from "@/lib/site-context";
import { getSiteIdentity } from "@/lib/site-settings";
import { getSiteBaseUrl } from "@/lib/sites";
import { breadcrumbJsonLd, productJsonLd } from "@/lib/structured-data";

export async function generateMetadata({
  params,
}: PageProps<"/[site]/urun/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const data = await getProductBySlug(slug);
  // Partial Prerender static shell'i 200 ile gönderdiği için notFound() durum
  // kodunu değiştiremiyor; soft-404'ün indekslenmesini meta ile engelliyoruz.
  if (!data) {
    return { title: "Ürün bulunamadı", robots: { index: false, follow: true } };
  }

  const siteId = await getCurrentSiteId();
  const identity = getSiteIdentity(siteId);
  const baseUrl = getSiteBaseUrl(siteId);
  const baseOg = openGraphBase(baseUrl, identity);

  const product = data.product;
  const title = product.meta_title || product.name;
  const description = formatProductMetaDescription(
    product.meta_description ||
      descriptionToText(product.description).slice(0, 160) ||
      `${product.name} - kurumsal promosyon ürünü.`,
    product.code
  );
  const canonical = isSafeSlug(slug) ? `/urun/${slug}` : undefined;
  const productImages = parseImages(product.images);
  const variantImages = data.variants.flatMap((variant) =>
    parseImages(variant.images)
  );
  const images = absoluteImages(baseUrl, productImages[0], variantImages[0]);
  const ogImage = images[0];

  return {
    title,
    description,
    alternates: canonical ? { canonical } : undefined,
    openGraph: {
      ...baseOg,
      title,
      description,
      url: canonical,
      images: ogImage ? [{ url: ogImage, alt: product.name }] : baseOg.images,
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: ogImage ? [ogImage] : undefined,
    },
  };
}

function Section({
  children,
  label,
}: {
  children: ReactNode;
  label: string;
}) {
  return (
    <section className="mt-12 border-t border-line pt-8">
      <p className="eyebrow">{label}</p>
      <div className="mt-5">{children}</div>
    </section>
  );
}

function ProductSkeleton() {
  return (
    <div className="grid gap-8 lg:grid-cols-2 lg:gap-14">
      <div className="aspect-square animate-pulse rounded-sm border border-line bg-surface/60" />
      <div className="space-y-4">
        <div className="h-9 w-3/4 animate-pulse rounded-sm bg-surface" />
        <div className="h-5 w-32 animate-pulse rounded-sm bg-surface" />
        <div className="h-12 w-full animate-pulse rounded-sm bg-surface" />
        <div className="h-24 w-full animate-pulse rounded-sm bg-surface" />
      </div>
    </div>
  );
}

async function ProductContent({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const data = await getProductBySlug(slug);
  if (!data) notFound();

  const siteId = await getCurrentSiteId();
  const baseUrl = getSiteBaseUrl(siteId);

  const { product, variants, category, parent } = data;
  const productImages = parseImages(product.images);
  const [whatsapp, quoteContact] = await Promise.all([
    getWhatsAppSupport(),
    getQuoteContact(),
  ]);

  const minQuantities = resolveMinQuantities(
    variants.map((variant) => ({
      variantId: variant.id,
      productId: product.id,
      categoryId: product.category_id,
      price: variant.price,
    }))
  );

  const detailVariants: ProductDetailVariant[] = variants.map((variant) => ({
    id: variant.id,
    name: variant.attr_name || product.name,
    images: parseImages(variant.images),
    price: variant.price,
    basePrice: variant.base_price,
    stock: variant.stock,
    minQuantity: minQuantities.get(variant.id) ?? 1,
  }));

  const description = descriptionToText(product.description);
  const dataUpdatedAtLabel = formatDataUpdateTimestamp(product.data_updated_at);
  const descriptionText =
    description && product.source === "xml" && dataUpdatedAtLabel
      ? `${description}\n\nSon veri güncelleme: ${dataUpdatedAtLabel}`
      : description;
  const dataUpdatedAt = parseSqliteDate(product.data_updated_at);
  const printPricesHtml = product.baski_fiyatlari ?? "";
  const hasPrintPrices = printPricesHtml.includes("<img");
  const tags = (product.tags ?? "")
    .split(",")
    .map((tag) => tag.trim())
    .filter(Boolean);

  const shareUrl = absoluteUrl(baseUrl, `/urun/${product.slug}`);

  const crumbs: Crumb[] = [
    { href: "/", label: "Ana Sayfa" },
    ...(parent ? [{ href: `/kategori/${parent.slug}`, label: parent.name }] : []),
    ...(category
      ? [{ href: `/kategori/${category.slug}`, label: category.name }]
      : []),
    { label: product.name },
  ];

  const siteIdentity = getSiteIdentity(siteId);

  return (
    <div>
      <JsonLd
        data={[
          productJsonLd({
            baseUrl,
            name: product.name,
            description: description.slice(0, 500),
            sku: product.code,
            image: productImages[0] ?? null,
            urlPath: `/urun/${product.slug}`,
            brandName: siteIdentity.siteName,
            categoryName: category?.name ?? null,
            dateModified: Number.isNaN(dataUpdatedAt.getTime())
              ? null
              : dataUpdatedAt.toISOString(),
          }),
          breadcrumbJsonLd(
            baseUrl,
            crumbs.map((crumb) => ({
              name: crumb.label,
              href: crumb.href ?? `/urun/${product.slug}`,
            }))
          ),
        ]}
      />
      <Breadcrumb items={crumbs} />

      <header className="mt-7 flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <div className="max-w-2xl">
          <p className="eyebrow">{category?.name ?? "Katalog"}</p>
          <h1 className="mt-3 font-display text-[2rem] leading-[1.05] font-semibold tracking-tight text-ink text-balance sm:text-4xl">
            {product.name}
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <p className="border-b border-line pb-1 font-mono text-[11px] tracking-[0.16em] text-ink-muted uppercase">
            Kod {product.code}
          </p>
          <WhatsAppShareButton
            title={product.name}
            url={shareUrl ?? `/urun/${product.slug}`}
          />
          <FavoriteButton productId={product.id} showLabel />
        </div>
      </header>

      <div className="mt-10">
        <ProductDetail
          categoryName={
            [parent?.name, category?.name].filter(Boolean).join(" > ") || null
          }
          productImages={productImages}
          productName={product.name}
          productUrl={shareUrl}
          quoteChannels={{
            email: quoteContact.email,
            phone: quoteContact.phone,
            whatsappNumber:
              whatsapp.enabled && whatsapp.number ? whatsapp.number : null,
          }}
          variants={detailVariants}
        />
      </div>

      {descriptionText ? (
        <Section label="Ürün açıklaması">
          <p className="max-w-3xl text-sm leading-7 whitespace-pre-line text-ink-muted">
            {descriptionText}
          </p>
        </Section>
      ) : null}

      {hasPrintPrices ? (
        <Section label="Baskı fiyatları">
          <div
            className="rich-text max-w-3xl rounded-sm border border-line bg-surface/60 p-6 text-sm leading-6 text-ink-muted"
            dangerouslySetInnerHTML={{ __html: printPricesHtml }}
          />
        </Section>
      ) : null}

      {tags.length > 0 ? (
        <Section label="Etiketler">
          <div className="flex flex-wrap gap-2">
            {tags.map((tag) => (
              <Link
                className="rounded-sm border border-line bg-paper px-3 py-1.5 font-mono text-[10px] tracking-[0.12em] text-ink-muted uppercase transition-colors hover:border-ink hover:text-ink"
                href={`/arama?q=${encodeURIComponent(tag)}`}
                key={tag}
              >
                {tag}
              </Link>
            ))}
          </div>
        </Section>
      ) : null}

      <RecentlyViewedTracker productId={product.id} />

      <SimilarProducts category={category} productId={product.id} />

      <RecentlyViewedSlider
        config={DEFAULT_CAROUSEL_STYLE}
        embedded
        excludeProductId={product.id}
        eyebrow={null}
        itemLimit={RECENTLY_VIEWED_MAX_ITEMS}
        link={null}
        linkLabel={null}
        subtitle={null}
        title="Son Gezilen Ürünler"
        titleClassName="mt-3 font-display text-2xl leading-none font-semibold tracking-tight text-ink sm:text-3xl"
      />
    </div>
  );
}

export default function ProductPage(props: PageProps<"/[site]/urun/[slug]">) {
  return (
    <div className="mx-auto w-full max-w-7xl flex-1 px-4 py-10 sm:py-14">
      <Suspense fallback={<ProductSkeleton />}>
        <ProductContent params={props.params} />
      </Suspense>
    </div>
  );
}
