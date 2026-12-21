import type {
  Content,
  CustomTableLayout,
  DynamicContent,
  StyleDictionary,
  TDocumentDefinitions,
} from "pdfmake/interfaces";
import {
  isCardElementEnabled,
  type CatalogConfig,
  type PriceDisplayMode,
  type StripConfig,
  type VatLabelMode,
} from "./catalog-types";
import type { CatalogLoadResult } from "./catalog-products";

export type CatalogPdfVariantRow = {
  name: string | null;
  price: number | null;
};

export type CatalogPdfProduct = {
  id: number;
  code: string;
  name: string;
  description: string;
  images: string[];
  variantNames: string[];
  variantRows: CatalogPdfVariantRow[];
  price: number | null;
  minQuantity: number;
  note: string;
};

export type CatalogPdfSection = {
  categoryName: string | null;
  products: CatalogPdfProduct[];
};

export type CatalogPdfInput = {
  siteName: string;
  logo: string | null;
  website: string;
  email: string | null;
  phone: string | null;
  dateLabel: string;
  config: CatalogConfig;
  sections: CatalogPdfSection[];
  vatRate: number;
};

export const CATALOG_FONT_FAMILY = "DejaVu";

export function formatCatalogPrice(value: number): string {
  return (
    new Intl.NumberFormat("tr-TR", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(value) + " ₺"
  );
}

export function formatCatalogPriceLabel(
  price: number,
  vatLabel: VatLabelMode,
  vatRate: number
): string {
  if (vatLabel === "exclude") {
    return `${formatCatalogPrice(netOfGross(price, vatRate))} + KDV`;
  }
  return formatCatalogPrice(price);
}

export function formatCatalogDate(date: Date): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Istanbul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((item) => item.type === type)?.value ?? "";
  return `${part("day")}.${part("month")}.${part("year")}`;
}

function netOfGross(gross: number, vatRate: number): number {
  return Math.round((gross / (1 + vatRate / 100)) * 100) / 100;
}

export function catalogResultToPdfInput(
  result: CatalogLoadResult,
  config: CatalogConfig,
  siteName: string,
  logo: string | null,
  website: string,
  email: string | null,
  phone: string | null,
  dateLabel: string
): CatalogPdfInput {
  const sections: CatalogPdfSection[] = result.sections.map((section) => ({
    categoryName: section.categoryName,
    products: section.products.map((product): CatalogPdfProduct => ({
      id: product.id,
      code: product.code,
      name: product.name,
      description: product.description,
      images: product.images,
      variantNames: product.variants
        .map((variant) => variant.name)
        .filter((name): name is string => Boolean(name)),
      variantRows: product.variants.map((variant) => ({
        name: variant.name,
        price: variant.price,
      })),
      price:
        product.variants.reduce<number | null>(
          (min, variant) =>
            variant.price === null
              ? min
              : min === null
                ? variant.price
                : Math.min(min, variant.price),
          null
        ),
      minQuantity: product.minQuantity,
      note: product.note,
    })),
  }));

  return {
    siteName,
    logo,
    website,
    email,
    phone,
    dateLabel,
    config,
    sections,
    vatRate: result.vatRate,
  };
}

function buildStyles(input: CatalogPdfInput): StyleDictionary {
  const primary = input.config.cover.background;
  const coverText = input.config.cover.textColor;
  return {
    coverCompany: { fontSize: 20, bold: true, color: coverText, alignment: "center" },
    coverTitle: { fontSize: 28, bold: true, color: coverText, alignment: "center" },
    coverCustomer: { fontSize: 14, color: coverText, alignment: "center" },
    coverContact: { fontSize: 10, color: coverText, alignment: "center" },
    coverDate: { fontSize: 10, color: coverText, alignment: "center" },
    tocTitle: { fontSize: 16, bold: true, margin: [0, 0, 0, 12], color: primary },
    tocItem: { fontSize: 10, color: "#3f3f46", margin: [0, 3, 0, 3] },
    tocNumber: { fontSize: 10, bold: true, color: primary },
    categoryHeader: { fontSize: 15, bold: true },
  };
}

function buildImagePlaceholder(name: string, height: number): Content {
  return {
    table: {
      widths: ["*"],
      heights: [height],
      body: [
        [
          {
            text: (name.trim()[0] ?? "?").toLocaleUpperCase("tr"),
            alignment: "center",
            fontSize: Math.min(40, Math.round(height / 3)),
            bold: true,
            color: "#c4c4cc",
            fillColor: "#f4f4f5",
          },
        ],
      ],
    },
    layout: "noBorders",
    margin: [0, 0, 0, 0],
  };
}

function buildStrip(
  strip: StripConfig,
  input: CatalogPdfInput,
  side: "header" | "footer"
): DynamicContent {
  return (currentPage: number, pageCount: number) => {
    const contactParts: string[] = [];
    if (strip.showWebsite && input.website) contactParts.push(input.website);
    if (strip.showEmail && input.email) contactParts.push(input.email);
    if (strip.showPhone && input.phone) contactParts.push(input.phone);

    const left: Content[] = [];
    if (strip.showLogo && input.logo) {
      left.push({ image: input.logo, fit: [96, 24], margin: [0, 2, 0, 0] });
    }
    if (side === "footer" && contactParts.length > 0) {
      left.push({ text: contactParts.join("  •  "), fontSize: 8, color: strip.text });
    }

    const right: Content[] = [];
    if (side === "header" && contactParts.length > 0) {
      right.push({ text: contactParts.join("  •  "), fontSize: 8, color: strip.text });
    }
    if (strip.showPageNumbers) {
      right.push({
        text: `Sayfa ${currentPage} / ${pageCount}`,
        fontSize: 8,
        bold: true,
        color: strip.text,
      });
    }
    if (left.length === 0 && right.length === 0) return null;

    const cellMargin: [number, number, number, number] =
      side === "header" ? [0, 6, 0, 10] : [0, 8, 0, 0];

    return {
      layout: "noBorders",
      table: {
        widths: ["*", "auto"],
        body: [
          [
            left.length > 0
              ? { stack: left, fillColor: strip.background, margin: cellMargin }
              : { text: "", fillColor: strip.background, margin: cellMargin },
            right.length > 0
              ? {
                  stack: right,
                  alignment: "right",
                  fillColor: strip.background,
                  margin: cellMargin,
                }
              : { text: "", fillColor: strip.background, margin: cellMargin },
          ],
        ],
      },
    };
  };
}

const COVER_SHADOW_LAYERS = [
  { dx: 0.5, dy: 0.6, alpha: 0.18 },
  { dx: 1.1, dy: 1.2, alpha: 0.12 },
  { dx: 1.8, dy: 2, alpha: 0.07 },
];

function blendHex(base: string, overlay: string, amount: number): string {
  const parse = (hex: string): [number, number, number] => {
    const value = hex.replace("#", "");
    return [
      parseInt(value.slice(0, 2), 16),
      parseInt(value.slice(2, 4), 16),
      parseInt(value.slice(4, 6), 16),
    ];
  };
  const [br, bg, bb] = parse(base);
  const [or, og, ob] = parse(overlay);
  const mix = (channel: number, other: number) =>
    Math.round(channel * (1 - amount) + other * amount)
      .toString(16)
      .padStart(2, "0");
  return `#${mix(br, or)}${mix(bg, og)}${mix(bb, ob)}`;
}

function buildCoverText(
  config: CatalogConfig,
  text: string,
  style: string,
  marginTop: number
): Content[] {
  const nodes: Content[] = [];
  if (config.cover.textShadow) {
    // pdfmake gölge desteklemediği için metnin kaydırılmış, arka planla
    // karıştırılmış kopyaları relativePosition ile altına çizilir.
    for (const layer of COVER_SHADOW_LAYERS) {
      nodes.push({
        text,
        style,
        color: blendHex(config.cover.background, "#000000", layer.alpha),
        relativePosition: { x: layer.dx, y: marginTop + layer.dy },
      });
    }
  }
  nodes.push({ text, style, margin: [0, marginTop, 0, 0] });
  return nodes;
}

function buildCoverSection(input: CatalogPdfInput): Content {
  const { config, siteName, dateLabel } = input;
  const contactParts = [
    input.phone,
    input.email,
    input.website,
  ].filter((part): part is string => Boolean(part));

  const stack: Content[] = [];
  if (input.logo) {
    stack.push({
      table: {
        widths: ["auto"],
        body: [
          [
            {
              image: input.logo,
              fit: [210, 84],
              margin: [14, 12, 14, 12],
              fillColor: "#ffffff",
            },
          ],
        ],
      },
      layout: "noBorders",
      alignment: "center",
    });
  }
  stack.push(
    ...buildCoverText(config, siteName, "coverCompany", input.logo ? 30 : 0)
  );
  stack.push(
    ...buildCoverText(
      config,
      config.cover.title || "Ürün Kataloğu",
      "coverTitle",
      12
    )
  );
  if (config.cover.customer) {
    stack.push(
      ...buildCoverText(config, config.cover.customer, "coverCustomer", 10)
    );
  }
  if (contactParts.length > 0) {
    stack.push(
      ...buildCoverText(config, contactParts.join("  •  "), "coverContact", 48)
    );
  }
  if (config.cover.showDate) {
    stack.push(...buildCoverText(config, dateLabel, "coverDate", 10));
  }

  // Section özellikleri (pageMargins, background, header, footer) pdfmake'te
  // section düğümünün kendisinde aranır; içteki section nesnesine yazılırsa yok sayılır.
  const node: Record<string, unknown> = {
    pageMargins: [48, 140, 48, 68],
    background: {
      canvas: [
        {
          type: "rect",
          x: 0,
          y: 0,
          w: 595.28,
          h: 841.89,
          color: config.cover.background,
        },
      ],
    },
    section: { stack },
  };
  if (!config.showStripsOnCover) {
    node.header = null;
    node.footer = null;
  }
  return node as unknown as Content;
}

function buildPriceBlock(
  price: number | null,
  display: PriceDisplayMode,
  vatLabel: VatLabelMode,
  vatRate: number,
  primary: string,
  fontSize: number,
  spacing: number
): Content | null {
  const margin: [number, number, number, number] = [0, 0, 0, spacing];
  if (display === "hide") return null;
  if (display === "ask") {
    return { text: "Fiyat Sorunuz", fontSize, bold: true, color: primary, margin };
  }
  if (price === null) {
    return { text: "Teklif isteyiniz", fontSize, bold: true, color: primary, margin };
  }
  return {
    text: formatCatalogPriceLabel(price, vatLabel, vatRate),
    fontSize,
    bold: true,
    color: "#18181b",
    margin,
  };
}

const A4_CONTENT_WIDTH = 515.28;

function framedLayout(
  borderWidth: number,
  borderColor: string,
  padding: number
): CustomTableLayout {
  return {
    hLineWidth: () => borderWidth,
    vLineWidth: () => borderWidth,
    hLineColor: () => borderColor,
    vLineColor: () => borderColor,
    paddingLeft: () => padding,
    paddingRight: () => padding,
    paddingTop: () => padding,
    paddingBottom: () => padding,
  };
}

function buildImageElement(
  product: CatalogPdfProduct,
  input: CatalogPdfInput
): Content {
  const { card, fields } = input.config;
  const colWidth = A4_CONTENT_WIDTH / input.config.gridColumns;
  const innerWidth = Math.max(
    24,
    colWidth -
      2 * card.padding -
      2 * (card.imagePadding + card.imageBorderWidth) -
      4
  );
  const content: Content[] = [];
  if (product.images[0]) {
    content.push({
      image: product.images[0],
      fit: [innerWidth, innerWidth],
      alignment: "center",
    });
  } else {
    content.push(buildImagePlaceholder(product.name, innerWidth));
  }
  if (fields.extraImages && product.images.length > 1) {
    const extras = product.images.slice(1, 4);
    const gap = 4;
    const extraSize = Math.max(
      14,
      Math.floor((innerWidth - (extras.length - 1) * gap) / extras.length)
    );
    content.push({
      columns: extras.map((src) => ({
        width: "*",
        stack: [
          { image: src, fit: [extraSize, extraSize], alignment: "center" },
        ],
      })),
      columnGap: gap,
      margin: [0, 4, 0, 0],
    });
  }
  return {
    table: {
      widths: ["*"],
      dontBreakRows: true,
      body: [[{ stack: content }]],
    },
    layout: framedLayout(
      card.imageBorderWidth,
      card.imageBorderColor,
      card.imagePadding
    ),
    margin: [0, 0, 0, card.elements.image.spacing],
  };
}

function buildProductCard(
  product: CatalogPdfProduct,
  input: CatalogPdfInput
): Content {
  const { fields, variantMode, price, cover, card } = input.config;
  const items: Content[] = [];

  for (const key of card.order) {
    const style = card.elements[key];
    const gap = style.spacing;
    if (key === "image") {
      if (fields.image) items.push(buildImageElement(product, input));
      continue;
    }
    if (!isCardElementEnabled(fields, key)) continue;

    switch (key) {
      case "name":
        if (!product.name) break;
        items.push({
          text: product.name,
          fontSize: style.fontSize,
          bold: true,
          color: "#18181b",
          margin: [0, 0, 0, gap],
        });
        break;
      case "sku":
        if (!product.code) break;
        items.push({
          text: product.code,
          fontSize: style.fontSize,
          color: "#71717a",
          margin: [0, 0, 0, gap],
        });
        break;
      case "description":
        if (!product.description) break;
        items.push({
          text: product.description,
          fontSize: style.fontSize,
          color: "#3f3f46",
          margin: [0, 0, 0, gap],
        });
        break;
      case "variants":
        if (variantMode === "summary") {
          if (product.variantNames.length === 0) break;
          items.push({
            text: product.variantNames.slice(0, 8).join(" · "),
            fontSize: style.fontSize,
            color: "#52525b",
            margin: [0, 0, 0, gap],
          });
        } else if (product.variantRows.length > 0) {
          const rowPriceVisible = price.display === "show";
          items.push({
            table: {
              widths: rowPriceVisible ? ["*", "auto"] : ["*"],
              dontBreakRows: true,
              body: product.variantRows.map((variant) => {
                const nameCell = {
                  text: variant.name ?? "",
                  fontSize: style.fontSize,
                  color: "#52525b",
                };
                if (!rowPriceVisible) return [nameCell];
                return [
                  nameCell,
                  {
                    text:
                      variant.price !== null
                        ? formatCatalogPriceLabel(
                            variant.price,
                            price.vatLabel,
                            input.vatRate
                          )
                        : "—",
                    fontSize: style.fontSize,
                    color: "#52525b",
                    alignment: "right" as const,
                  },
                ];
              }),
            },
            layout: "noBorders",
            margin: [0, 0, 0, gap],
          });
        }
        break;
      case "price": {
        const block = buildPriceBlock(
          product.price,
          price.display,
          price.vatLabel,
          input.vatRate,
          cover.background,
          style.fontSize,
          gap
        );
        if (block) items.push(block);
        break;
      }
      case "moq":
        if (product.minQuantity <= 1) break;
        items.push({
          text: `Minimum sipariş: ${product.minQuantity} adet`,
          fontSize: style.fontSize,
          color: cover.background,
          margin: [0, 0, 0, gap],
        });
        break;
      case "note":
        if (!product.note) break;
        items.push({
          text: product.note,
          fontSize: style.fontSize,
          italics: true,
          color: "#a16207",
          margin: [0, 0, 0, gap],
        });
        break;
    }
  }

  return {
    table: {
      widths: ["*"],
      dontBreakRows: true,
      body: [[{ stack: items }]],
    },
    layout: framedLayout(card.borderWidth, card.borderColor, card.padding),
  };
}

function chunk<T>(items: T[], size: number): T[][] {
  const result: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    result.push(items.slice(i, i + size));
  }
  return result;
}

function buildProductGrid(products: CatalogPdfProduct[], input: CatalogPdfInput): Content[] {
  const width = input.config.gridColumns;
  return chunk(products, width).map((row) => ({
    table: {
      widths: Array(width).fill("*") as string[],
      dontBreakRows: true,
      body: [row.map((product) => buildProductCard(product, input))],
    },
    layout: "noBorders",
    margin: [0, 0, 0, 10],
  }));
}

function buildToc(input: CatalogPdfInput): Content {
  return {
    toc: {
      title: { text: input.config.toc.title, style: "tocTitle" },
      textStyle: "tocItem",
      numberStyle: "tocNumber",
      hideEmpty: true,
    },
    pageBreak: "after",
  };
}

export function buildCatalogDocDefinition(input: CatalogPdfInput): TDocumentDefinitions {
  const { config } = input;
  const styles = buildStyles(input);
  const content: Content[] = [];

  if (config.cover.enabled) {
    content.push(buildCoverSection(input));
  }

  const main: Content[] = [];
  const hasCategories = input.sections.some(
    (section) => section.categoryName !== null
  );
  if (config.toc.enabled && hasCategories) {
    main.push(buildToc(input));
  }

  input.sections.forEach((section, index) => {
    if (section.products.length === 0) return;
    if (section.categoryName !== null) {
      const header: Content = {
        table: {
          widths: ["*"],
          dontBreakRows: true,
          body: [
            [
              {
                text: section.categoryName,
                style: "categoryHeader",
                tocItem: true,
                color: config.categoryHeader.text,
                fillColor: config.categoryHeader.background,
                margin: [12, 8, 12, 8],
              },
            ],
          ],
        },
        layout: "noBorders",
        margin: [0, 2, 0, 10],
      };
      if (config.separators === "page" && index > 0) {
        header.pageBreak = "before";
      }
      main.push(header);
    }
    main.push(...buildProductGrid(section.products, input));
  });

  if (main.length === 0) {
    main.push({ text: "Katalogda görüntülenecek ürün bulunamadı.", alignment: "center", margin: [0, 80, 0, 0] });
  }
  // Ana içerik ayrı bir section: kapak sayfasından sonra yeni sayfada başlar ve
  // kapaktaki özel sayfa özellikleri (arka plan, şeritsizlik) buraya taşınmaz.
  content.push({ section: { stack: main } });

  const doc: TDocumentDefinitions = {
    pageSize: "A4",
    pageMargins: [40, 78, 40, 68],
    defaultStyle: { font: CATALOG_FONT_FAMILY, fontSize: 9, color: "#18181b" },
    styles,
    content,
    info: {
      title: config.cover.title || `${input.siteName} Kataloğu`,
      author: input.siteName,
    },
  };
  if (config.header.enabled) {
    doc.header = buildStrip(config.header, input, "header");
  }
  if (config.footer.enabled) {
    doc.footer = buildStrip(config.footer, input, "footer");
  }
  return doc;
}
