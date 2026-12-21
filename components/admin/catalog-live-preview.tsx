"use client";

import { useEffect, useMemo, useState } from "react";
import { FileText, Loader2, X } from "lucide-react";
import {
  catalogResultToPdfInput,
  formatCatalogDate,
  formatCatalogPriceLabel,
} from "@/lib/catalog-pdf";
import {
  prepareBrowserImages,
  previewCatalogPdfBlob,
} from "@/lib/catalog-pdf-browser";
import type {
  CatalogLoadResult,
  CatalogProductData,
} from "@/lib/catalog-products";
import {
  isCardElementEnabled,
  type CatalogCardElementKey,
  type CatalogConfig,
  type StripConfig,
} from "@/lib/catalog-types";

function proxySrc(src: string): string {
  return /^https?:\/\//i.test(src)
    ? `/api/catalog-images?url=${encodeURIComponent(src)}`
    : src;
}

function productMinPrice(product: CatalogProductData): number | null {
  return product.variants.reduce<number | null>(
    (min, variant) =>
      variant.price === null
        ? min
        : min === null
          ? variant.price
          : Math.min(min, variant.price),
    null
  );
}

function ProductImage({
  height,
  product,
}: {
  height: string;
  product: CatalogProductData;
}) {
  const first = product.images[0];
  if (first) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        alt={product.name}
        className="w-full rounded-sm bg-white object-contain"
        src={proxySrc(first)}
        style={{ height }}
      />
    );
  }
  return (
    <div
      className="flex w-full items-center justify-center rounded-sm bg-zinc-50 text-3xl font-bold text-zinc-300"
      style={{ height }}
    >
      {(product.name.trim()[0] ?? "?").toLocaleUpperCase("tr")}
    </div>
  );
}

function PriceLine({
  config,
  fontSize,
  marginBottom,
  product,
  vatRate,
}: {
  config: CatalogConfig;
  fontSize: number;
  marginBottom: number;
  product: CatalogProductData;
  vatRate: number;
}) {
  if (config.price.display === "hide") return null;
  const style = { fontSize, marginBottom };
  if (config.price.display === "ask") {
    return (
      <p
        className="font-bold"
        style={{ ...style, color: config.cover.background }}
      >
        Fiyat Sorunuz
      </p>
    );
  }
  const price = productMinPrice(product);
  if (price === null) {
    return (
      <p
        className="font-bold"
        style={{ ...style, color: config.cover.background }}
      >
        Teklif isteyiniz
      </p>
    );
  }
  return (
    <p className="font-bold text-zinc-900" style={style}>
      {formatCatalogPriceLabel(price, config.price.vatLabel, vatRate)}
    </p>
  );
}

function ProductCard({
  cardHeight,
  config,
  product,
  vatRate,
}: {
  cardHeight: string;
  config: CatalogConfig;
  product: CatalogProductData;
  vatRate: number;
}) {
  const { card, fields } = config;
  const px = (pt: number) => pt * 1.15;
  const gap = (key: CatalogCardElementKey) => ({
    marginBottom: Math.max(1, px(card.elements[key].spacing)),
  });

  function renderElement(key: CatalogCardElementKey) {
    const element = card.elements[key];
    switch (key) {
      case "image":
        return (
          <div
            key={key}
            style={{
              border:
                card.imageBorderWidth > 0
                  ? `${Math.max(1, Math.round(card.imageBorderWidth))}px solid ${card.imageBorderColor}`
                  : undefined,
              padding: Math.max(0, Math.round(card.imagePadding)),
              ...gap("image"),
            }}
          >
            <ProductImage height={cardHeight} product={product} />
            {fields.extraImages && product.images.length > 1 ? (
              <div className="mt-1.5 grid grid-cols-3 gap-1">
                {product.images.slice(1, 4).map((src, index) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    alt=""
                    className="h-8 w-full rounded-sm border border-zinc-200 object-cover"
                    key={`${src}-${index}`}
                    src={proxySrc(src)}
                  />
                ))}
              </div>
            ) : null}
          </div>
        );
      case "name":
        return (
          <p
            className="font-bold leading-snug text-zinc-900"
            key={key}
            style={{ fontSize: px(element.fontSize), ...gap(key) }}
          >
            {product.name}
          </p>
        );
      case "sku":
        return (
          <p
            className="font-mono text-zinc-500"
            key={key}
            style={{ fontSize: px(element.fontSize), ...gap(key) }}
          >
            {product.code}
          </p>
        );
      case "description":
        if (!product.description) return null;
        return (
          <p
            className="line-clamp-3 leading-snug text-zinc-600"
            key={key}
            style={{ fontSize: px(element.fontSize), ...gap(key) }}
          >
            {product.description}
          </p>
        );
      case "variants": {
        if (config.variantMode === "summary") {
          const names = product.variants
            .map((variant) => variant.name)
            .filter((name): name is string => Boolean(name));
          if (names.length === 0) return null;
          return (
            <p
              className="truncate text-zinc-500"
              key={key}
              style={{ fontSize: px(element.fontSize), ...gap(key) }}
            >
              {names.join(" · ")}
            </p>
          );
        }
        if (product.variants.length === 0) return null;
        return (
          <ul
            className="space-y-0.5 text-zinc-600"
            key={key}
            style={{ fontSize: px(element.fontSize), ...gap(key) }}
          >
            {product.variants.map((variant) => (
              <li
                className="flex items-baseline justify-between gap-2"
                key={variant.id}
              >
                <span className="min-w-0 truncate">
                  {variant.name ?? "Standart"}
                </span>
                {config.fields.price &&
                config.price.display === "show" &&
                variant.price !== null ? (
                  <span className="shrink-0 font-semibold">
                    {formatCatalogPriceLabel(
                      variant.price,
                      config.price.vatLabel,
                      vatRate
                    )}
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        );
      }
      case "price":
        return (
          <PriceLine
            config={config}
            fontSize={px(element.fontSize)}
            key={key}
            marginBottom={px(element.spacing)}
            product={product}
            vatRate={vatRate}
          />
        );
      case "moq":
        if (product.minQuantity <= 1) return null;
        return (
          <p
            className="font-semibold"
            key={key}
            style={{
              color: config.cover.background,
              fontSize: px(element.fontSize),
              ...gap(key),
            }}
          >
            Minimum sipariş: {product.minQuantity} adet
          </p>
        );
      case "note":
        if (!product.note) return null;
        return (
          <p
            className="italic leading-snug text-amber-700"
            key={key}
            style={{ fontSize: px(element.fontSize), ...gap(key) }}
          >
            {product.note}
          </p>
        );
      default:
        return null;
    }
  }

  return (
    <div
      className="break-inside-avoid rounded-sm bg-white"
      style={{
        border:
          card.borderWidth > 0
            ? `${Math.max(1, Math.round(card.borderWidth))}px solid ${card.borderColor}`
            : "1px dashed #e4e4e7",
        padding: Math.max(2, Math.round(card.padding * 1.1)),
      }}
    >
      {card.order.map((key) =>
        isCardElementEnabled(fields, key) ? renderElement(key) : null
      )}
    </div>
  );
}

function StripBar({
  contact,
  pageLabel,
  site,
  strip,
}: {
  contact: string;
  pageLabel: string;
  site: { siteName: string; logoUrl: string | null };
  strip: StripConfig;
}) {
  if (!strip.enabled) return null;
  return (
    <div
      className="flex min-h-7 items-center justify-between gap-2 px-2 py-1 text-[10px]"
      style={{ backgroundColor: strip.background, color: strip.text }}
    >
      <span className="flex min-w-0 items-center gap-2">
        {strip.showLogo && site.logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            alt=""
            className="h-5 w-auto object-contain"
            src={proxySrc(site.logoUrl)}
          />
        ) : null}
        {strip.showWebsite || strip.showEmail || strip.showPhone ? (
          <span className="truncate">{contact}</span>
        ) : null}
      </span>
      {strip.showPageNumbers ? (
        <span className="shrink-0 font-semibold">{pageLabel}</span>
      ) : null}
    </div>
  );
}

export function CatalogLivePreview({
  config,
  error,
  loading,
  result,
  site,
}: {
  config: CatalogConfig;
  error: string | null;
  loading: boolean;
  result: CatalogLoadResult | null;
  site: {
    siteName: string;
    logoUrl: string | null;
    website: string;
    email: string | null;
    phone: string | null;
  };
}) {
  const [pdfBusy, setPdfBusy] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (pdfUrl) URL.revokeObjectURL(pdfUrl);
    };
  }, [pdfUrl]);

  const contactParts = useMemo(() => {
    const parts: string[] = [];
    if (site.website) parts.push(site.website);
    if (site.email) parts.push(site.email);
    if (site.phone) parts.push(site.phone);
    return parts.join("  •  ");
  }, [site]);

  async function openPdfPreview() {
    if (!result) return;
    setPdfBusy(true);
    setPdfError(null);
    try {
      const input = catalogResultToPdfInput(
        result,
        config,
        site.siteName,
        site.logoUrl,
        site.website,
        site.email,
        site.phone,
        formatCatalogDate(new Date())
      );
      const ready = await prepareBrowserImages({
        ...input,
        logo: input.logo ? proxySrc(input.logo) : null,
        sections: input.sections.map((section) => ({
          ...section,
          products: section.products.map((product) => ({
            ...product,
            images: product.images.map(proxySrc),
          })),
        })),
      });
      const blob = await previewCatalogPdfBlob(ready);
      if (pdfUrl) URL.revokeObjectURL(pdfUrl);
      setPdfUrl(URL.createObjectURL(blob));
    } catch (err) {
      setPdfError((err as Error).message);
    } finally {
      setPdfBusy(false);
    }
  }

  const cardHeight =
    config.gridColumns === 3
      ? "h-40"
      : config.gridColumns === 4
        ? "h-32"
        : config.gridColumns === 5
          ? "h-24"
          : "h-20";
  const gridClass =
    config.gridColumns === 3
      ? "grid-cols-3"
      : config.gridColumns === 4
        ? "grid-cols-4"
        : config.gridColumns === 5
          ? "grid-cols-5"
          : "grid-cols-6";
  const coverTextStyle = {
    color: config.cover.textColor,
    textShadow: config.cover.textShadow
      ? "0 1px 2px rgba(0,0,0,0.35), 0 2px 6px rgba(0,0,0,0.22)"
      : undefined,
  };
  const vatRate = result?.vatRate ?? 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-sm text-zinc-500">
          {loading ? (
            <>
              <Loader2 className="size-4 animate-spin text-orange-600" />
              Önizleme hazırlanıyor...
            </>
          ) : (
            <>
              {result
                ? `${result.productCount} ürün, ${result.sections.length} bölüm`
                : "Önizleme bekleniyor"}
            </>
          )}
        </div>
        <div className="flex items-center gap-2">
          <button
            className="inline-flex items-center justify-center gap-2 rounded-sm border border-line-strong bg-paper px-4 py-2 text-sm font-semibold text-ink transition hover:border-ink/40 hover:bg-surface disabled:cursor-not-allowed disabled:opacity-60"
            disabled={pdfBusy || !result}
            onClick={() => void openPdfPreview()}
            type="button"
          >
            {pdfBusy ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <FileText className="size-4" />
            )}
            PDF Önizle
          </button>
          {pdfUrl ? (
            <button
              aria-label="PDF önizlemeyi kapat"
              className="rounded-sm border border-line-strong p-2 text-ink-muted transition hover:border-ink/40 hover:text-ink"
              onClick={() => {
                URL.revokeObjectURL(pdfUrl);
                setPdfUrl(null);
              }}
              type="button"
            >
              <X size={14} />
            </button>
          ) : null}
        </div>
      </div>

      {error || pdfError ? (
        <p className="rounded-sm border border-red-200 bg-red-50 px-3 py-2 text-sm font-medium text-red-700">
          {error ?? pdfError}
        </p>
      ) : null}

      {pdfUrl ? (
        <iframe
          className="h-[80vh] w-full rounded-sm border border-line bg-paper"
          src={pdfUrl}
          title="Katalog PDF önizleme"
        />
      ) : (
        <div className="search-scroll max-h-[75vh] overflow-y-auto rounded-sm border border-line bg-zinc-100 p-4">
          {result ? (
            <div className="mx-auto w-full max-w-[794px] space-y-4">
              {config.cover.enabled ? (
                <div
                  className="flex aspect-[210/297] flex-col overflow-hidden rounded-sm shadow-md"
                  style={{ backgroundColor: config.cover.background }}
                >
                  {config.showStripsOnCover ? (
                    <StripBar
                      contact={contactParts}
                      pageLabel="Sayfa X / Y"
                      site={site}
                      strip={config.header}
                    />
                  ) : null}
                  <div className="flex flex-1 flex-col items-center justify-center gap-3 px-10 text-center">
                    {site.logoUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        alt=""
                        className="max-h-28 w-auto object-contain"
                        src={proxySrc(site.logoUrl)}
                      />
                    ) : null}
                    <p className="text-xl font-bold" style={coverTextStyle}>
                      {site.siteName}
                    </p>
                    {config.cover.title ? (
                      <p
                        className="max-w-md text-2xl font-bold leading-snug"
                        style={coverTextStyle}
                      >
                        {config.cover.title}
                      </p>
                    ) : null}
                    {config.cover.customer ? (
                      <p className="text-sm" style={coverTextStyle}>
                        {config.cover.customer} için hazırlanmıştır
                      </p>
                    ) : null}
                    <div
                      className="mt-6 space-y-1 text-[11px]"
                      style={coverTextStyle}
                    >
                      {contactParts ? <p>{contactParts}</p> : null}
                      {config.cover.showDate ? (
                        <p>{formatCatalogDate(new Date())}</p>
                      ) : null}
                    </div>
                  </div>
                  {config.showStripsOnCover ? (
                    <StripBar
                      contact={contactParts}
                      pageLabel="Sayfa X / Y"
                      site={site}
                      strip={config.footer}
                    />
                  ) : null}
                </div>
              ) : null}

              {config.toc.enabled && result.sections.length > 0 ? (
                <div className="rounded-sm bg-white p-8 shadow-md">
                  <p
                    className="mb-4 text-base font-bold"
                    style={{ color: config.cover.background }}
                  >
                    {config.toc.title}
                  </p>
                  <ul className="space-y-1.5">
                    {result.sections.map((section, index) =>
                      section.categoryName ? (
                        <li
                          className="flex items-baseline gap-2 text-sm"
                          key={`${section.categoryName}-${index}`}
                        >
                          <span className="text-zinc-700">
                            {section.categoryName}
                          </span>
                          <span className="flex-1 border-b border-dotted border-zinc-300" />
                          <span
                            className="font-bold"
                            style={{ color: config.cover.background }}
                          >
                            —
                          </span>
                        </li>
                      ) : null
                    )}
                  </ul>
                </div>
              ) : null}

              {result.sections.map((section, sectionIndex) => (
                <div
                  className="flex min-h-[900px] flex-col overflow-hidden rounded-sm bg-white shadow-md"
                  key={`section-${sectionIndex}`}
                >
                  <StripBar
                    contact={contactParts}
                    pageLabel="Sayfa X / Y"
                    site={site}
                    strip={config.header}
                  />
                  <div className="flex-1 px-8 py-6">
                    {section.categoryName ? (
                      <div
                        className="mb-4 rounded-sm px-3 py-2 text-lg font-bold"
                        style={{
                          backgroundColor:
                            config.categoryHeader.background,
                          color: config.categoryHeader.text,
                        }}
                      >
                        {section.categoryName}
                      </div>
                    ) : null}
                    <div className={`grid gap-3 ${gridClass}`}>
                      {section.products.map((product) => (
                        <ProductCard
                          cardHeight={cardHeight}
                          config={config}
                          key={product.id}
                          product={product}
                          vatRate={vatRate}
                        />
                      ))}
                    </div>
                  </div>
                  <StripBar
                    contact={contactParts}
                    pageLabel="Sayfa X / Y"
                    site={site}
                    strip={config.footer}
                  />
                </div>
              ))}
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
