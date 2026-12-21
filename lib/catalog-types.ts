export type CatalogScope =
  | { mode: "all" }
  | { mode: "categories"; categoryIds: number[] }
  | { mode: "manual"; productIds: number[] };

export type VariantDisplayMode = "summary" | "rows";

export type PriceDisplayMode = "show" | "hide" | "ask";

export type VatLabelMode = "include" | "exclude";

export type CategorySeparatorMode = "none" | "inline" | "page";

export type CatalogGridColumns = 3 | 4 | 5 | 6;

export type CatalogFields = {
  image: boolean;
  extraImages: boolean;
  name: boolean;
  sku: boolean;
  description: boolean;
  variantNames: boolean;
  price: boolean;
  moq: boolean;
  note: boolean;
};

export type StripConfig = {
  enabled: boolean;
  background: string;
  text: string;
  showLogo: boolean;
  showWebsite: boolean;
  showEmail: boolean;
  showPhone: boolean;
  showPageNumbers: boolean;
};

export type CatalogCardElementKey =
  | "image"
  | "name"
  | "sku"
  | "description"
  | "variants"
  | "price"
  | "moq"
  | "note";

export const CATALOG_CARD_ELEMENT_ORDER: CatalogCardElementKey[] = [
  "image",
  "name",
  "sku",
  "description",
  "variants",
  "price",
  "moq",
  "note",
];

export const CATALOG_CARD_ELEMENT_LABELS: Record<
  CatalogCardElementKey,
  string
> = {
  image: "Ürün görseli",
  name: "Ürün adı",
  sku: "Ürün kodu",
  description: "Açıklama / ölçü",
  variants: "Varyantlar",
  price: "Fiyat",
  moq: "Min. sipariş adedi",
  note: "Ürün notu",
};

export const CATALOG_CARD_ELEMENT_FIELDS: Record<
  CatalogCardElementKey,
  keyof CatalogFields
> = {
  image: "image",
  name: "name",
  sku: "sku",
  description: "description",
  variants: "variantNames",
  price: "price",
  moq: "moq",
  note: "note",
};

export function isCardElementEnabled(
  fields: CatalogFields,
  key: CatalogCardElementKey
): boolean {
  return fields[CATALOG_CARD_ELEMENT_FIELDS[key]];
}

export type CatalogCardElementStyle = {
  fontSize: number;
  spacing: number;
};

export type CatalogCardConfig = {
  padding: number;
  borderWidth: number;
  borderColor: string;
  imageBorderWidth: number;
  imageBorderColor: string;
  imagePadding: number;
  order: CatalogCardElementKey[];
  elements: Record<CatalogCardElementKey, CatalogCardElementStyle>;
};

const DEFAULT_CARD_ELEMENTS: Record<
  CatalogCardElementKey,
  CatalogCardElementStyle
> = {
  image: { fontSize: 8, spacing: 6 },
  name: { fontSize: 10, spacing: 3 },
  sku: { fontSize: 8, spacing: 4 },
  description: { fontSize: 8, spacing: 2 },
  variants: { fontSize: 8, spacing: 2 },
  price: { fontSize: 11, spacing: 4 },
  moq: { fontSize: 8, spacing: 2 },
  note: { fontSize: 8, spacing: 2 },
};

function defaultCardConfig(): CatalogCardConfig {
  const elements = {} as Record<
    CatalogCardElementKey,
    CatalogCardElementStyle
  >;
  for (const key of CATALOG_CARD_ELEMENT_ORDER) {
    elements[key] = { ...DEFAULT_CARD_ELEMENTS[key] };
  }
  return {
    padding: 9,
    borderWidth: 1,
    borderColor: "#e4e4e7",
    imageBorderWidth: 1,
    imageBorderColor: "#e4e4e7",
    imagePadding: 0,
    order: [...CATALOG_CARD_ELEMENT_ORDER],
    elements,
  };
}

export type CatalogConfig = {
  scope: CatalogScope;
  separators: CategorySeparatorMode;
  variantMode: VariantDisplayMode;
  gridColumns: CatalogGridColumns;
  fields: CatalogFields;
  card: CatalogCardConfig;
  categoryHeader: {
    background: string;
    text: string;
  };
  price: {
    display: PriceDisplayMode;
    vatLabel: VatLabelMode;
  };
  cover: {
    enabled: boolean;
    title: string;
    customer: string;
    showDate: boolean;
    background: string;
    textColor: string;
    textShadow: boolean;
  };
  toc: {
    enabled: boolean;
    title: string;
  };
  header: StripConfig;
  footer: StripConfig;
  showStripsOnCover: boolean;
};

const DEFAULT_FIELDS: CatalogFields = {
  image: true,
  extraImages: false,
  name: true,
  sku: true,
  description: true,
  variantNames: true,
  price: true,
  moq: false,
  note: false,
};

const DEFAULT_STRIP: StripConfig = {
  enabled: true,
  background: "#17513e",
  text: "#ffffff",
  showLogo: true,
  showWebsite: true,
  showEmail: true,
  showPhone: true,
  showPageNumbers: true,
};

export const DEFAULT_CATALOG_CONFIG: CatalogConfig = {
  scope: { mode: "all" },
  separators: "inline",
  variantMode: "summary",
  gridColumns: 3,
  fields: { ...DEFAULT_FIELDS },
  card: defaultCardConfig(),
  categoryHeader: { background: "#17513e", text: "#ffffff" },
  price: { display: "show", vatLabel: "include" },
  cover: {
    enabled: true,
    title: "",
    customer: "",
    showDate: true,
    background: "#17513e",
    textColor: "#ffffff",
    textShadow: false,
  },
  toc: { enabled: true, title: "İçindekiler" },
  header: { ...DEFAULT_STRIP, background: "#17513e", text: "#ffffff" },
  footer: { ...DEFAULT_STRIP, background: "#f4f4f5", text: "#3f3f46" },
  showStripsOnCover: false,
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function asString(value: unknown, fallback: string, maxLength = 200): string {
  return typeof value === "string" ? value.trim().slice(0, maxLength) : fallback;
}

function asBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback;
}

function asColor(value: unknown, fallback: string): string {
  if (typeof value !== "string") return fallback;
  return /^#[0-9a-fA-F]{6}$/.test(value.trim()) ? value.trim() : fallback;
}

function defaultCoverTextColor(background: string): string {
  const value = background.replace("#", "");
  const [r, g, b] = [
    parseInt(value.slice(0, 2), 16),
    parseInt(value.slice(2, 4), 16),
    parseInt(value.slice(4, 6), 16),
  ];
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.6 ? "#18181b" : "#ffffff";
}

function normalizeScope(value: unknown): CatalogScope {
  if (!isRecord(value)) return { mode: "all" };
  if (value.mode === "categories" && Array.isArray(value.categoryIds)) {
    const categoryIds = (value.categoryIds as unknown[])
      .filter((id): id is number => Number.isInteger(id) && (id as number) > 0)
      .slice(0, 500);
    return categoryIds.length > 0
      ? { mode: "categories", categoryIds }
      : { mode: "all" };
  }
  if (value.mode === "manual" && Array.isArray(value.productIds)) {
    const productIds = (value.productIds as unknown[])
      .filter((id): id is number => Number.isInteger(id) && (id as number) > 0)
      .slice(0, 2000);
    return productIds.length > 0
      ? { mode: "manual", productIds }
      : { mode: "all" };
  }
  return { mode: "all" };
}

function asNumber(
  value: unknown,
  fallback: number,
  min: number,
  max: number
): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  const clamped = Math.min(max, Math.max(min, value));
  return Math.round(clamped * 2) / 2;
}

function normalizeCard(value: unknown): CatalogCardConfig {
  const fallback = defaultCardConfig();
  if (!isRecord(value)) return fallback;

  const order: CatalogCardElementKey[] = [];
  const rawOrder = Array.isArray(value.order) ? value.order : [];
  for (const entry of rawOrder) {
    if (
      typeof entry === "string" &&
      (CATALOG_CARD_ELEMENT_ORDER as string[]).includes(entry) &&
      !order.includes(entry as CatalogCardElementKey)
    ) {
      order.push(entry as CatalogCardElementKey);
    }
  }
  for (const key of CATALOG_CARD_ELEMENT_ORDER) {
    if (!order.includes(key)) order.push(key);
  }

  const rawElements = isRecord(value.elements) ? value.elements : {};
  const elements = {} as Record<
    CatalogCardElementKey,
    CatalogCardElementStyle
  >;
  for (const key of CATALOG_CARD_ELEMENT_ORDER) {
    const raw = isRecord(rawElements[key])
      ? (rawElements[key] as Record<string, unknown>)
      : {};
    elements[key] = {
      fontSize: asNumber(
        raw.fontSize,
        fallback.elements[key].fontSize,
        5,
        24
      ),
      spacing: asNumber(raw.spacing, fallback.elements[key].spacing, 0, 24),
    };
  }

  return {
    padding: asNumber(value.padding, fallback.padding, 0, 24),
    borderWidth: asNumber(value.borderWidth, fallback.borderWidth, 0, 4),
    borderColor: asColor(value.borderColor, fallback.borderColor),
    imageBorderWidth: asNumber(
      value.imageBorderWidth,
      fallback.imageBorderWidth,
      0,
      4
    ),
    imageBorderColor: asColor(
      value.imageBorderColor,
      fallback.imageBorderColor
    ),
    imagePadding: asNumber(value.imagePadding, fallback.imagePadding, 0, 20),
    order,
    elements,
  };
}

function normalizeStrip(value: unknown, fallback: StripConfig): StripConfig {
  if (!isRecord(value)) return { ...fallback };
  return {
    enabled: asBoolean(value.enabled, fallback.enabled),
    background: asColor(value.background, fallback.background),
    text: asColor(value.text, fallback.text),
    showLogo: asBoolean(value.showLogo, fallback.showLogo),
    showWebsite: asBoolean(value.showWebsite, fallback.showWebsite),
    showEmail: asBoolean(value.showEmail, fallback.showEmail),
    showPhone: asBoolean(value.showPhone, fallback.showPhone),
    showPageNumbers: asBoolean(value.showPageNumbers, fallback.showPageNumbers),
  };
}

export function normalizeCatalogConfig(value: unknown): CatalogConfig {
  if (!isRecord(value)) return { ...DEFAULT_CATALOG_CONFIG };
  const fields = isRecord(value.fields) ? value.fields : {};
  const price = isRecord(value.price) ? value.price : {};
  const cover = isRecord(value.cover) ? value.cover : {};
  const toc = isRecord(value.toc) ? value.toc : {};
  const columns: CatalogGridColumns =
    value.gridColumns === 4 ||
    value.gridColumns === 5 ||
    value.gridColumns === 6
      ? value.gridColumns
      : 3;
  const variantMode: VariantDisplayMode =
    value.variantMode === "rows" ? "rows" : "summary";
  const separators: CategorySeparatorMode =
    value.separators === "page" || value.separators === "none"
      ? value.separators
      : "inline";
  const display: PriceDisplayMode =
    price.display === "hide" || price.display === "ask"
      ? price.display
      : "show";
  const coverBackground = asColor(
    cover.background,
    DEFAULT_CATALOG_CONFIG.cover.background
  );
  const categoryHeader = isRecord(value.categoryHeader)
    ? value.categoryHeader
    : {};
  const categoryHeaderBackground = asColor(
    categoryHeader.background,
    DEFAULT_CATALOG_CONFIG.categoryHeader.background
  );
  return {
    scope: normalizeScope(value.scope),
    separators,
    variantMode,
    gridColumns: columns,
    fields: {
      image: asBoolean(fields.image, DEFAULT_FIELDS.image),
      extraImages: asBoolean(fields.extraImages, DEFAULT_FIELDS.extraImages),
      name: asBoolean(fields.name, DEFAULT_FIELDS.name),
      sku: asBoolean(fields.sku, DEFAULT_FIELDS.sku),
      description: asBoolean(fields.description, DEFAULT_FIELDS.description),
      variantNames: asBoolean(fields.variantNames, DEFAULT_FIELDS.variantNames),
      price: asBoolean(fields.price, DEFAULT_FIELDS.price),
      moq: asBoolean(fields.moq, DEFAULT_FIELDS.moq),
      note: asBoolean(fields.note, DEFAULT_FIELDS.note),
    },
    card: normalizeCard(value.card),
    categoryHeader: {
      background: categoryHeaderBackground,
      text: asColor(
        categoryHeader.text,
        defaultCoverTextColor(categoryHeaderBackground)
      ),
    },
    price: {
      display,
      vatLabel: price.vatLabel === "exclude" ? "exclude" : "include",
    },
    cover: {
      enabled: asBoolean(cover.enabled, DEFAULT_CATALOG_CONFIG.cover.enabled),
      title: asString(cover.title, "", 120),
      customer: asString(cover.customer, "", 120),
      showDate: asBoolean(cover.showDate, DEFAULT_CATALOG_CONFIG.cover.showDate),
      background: coverBackground,
      textColor: asColor(cover.textColor, defaultCoverTextColor(coverBackground)),
      textShadow: asBoolean(cover.textShadow, DEFAULT_CATALOG_CONFIG.cover.textShadow),
    },
    toc: {
      enabled: asBoolean(toc.enabled, DEFAULT_CATALOG_CONFIG.toc.enabled),
      title: asString(toc.title, DEFAULT_CATALOG_CONFIG.toc.title, 60),
    },
    header: normalizeStrip(value.header, DEFAULT_CATALOG_CONFIG.header),
    footer: normalizeStrip(value.footer, DEFAULT_CATALOG_CONFIG.footer),
    showStripsOnCover: asBoolean(
      value.showStripsOnCover,
      DEFAULT_CATALOG_CONFIG.showStripsOnCover
    ),
  };
}

export function catalogScopeSummary(
  config: CatalogConfig,
  productCount: number,
  categoryNames: string[]
): string {
  if (config.scope.mode === "categories") {
    return categoryNames.length > 0
      ? `Kategoriler (${productCount}): ${categoryNames.join(", ")}`
      : `Kategoriler (${productCount})`;
  }
  if (config.scope.mode === "manual") {
    return `Manuel seçim (${productCount} ürün)`;
  }
  return `Tüm ürünler (${productCount})`;
}
