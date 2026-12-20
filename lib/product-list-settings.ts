export const PRODUCT_LIST_SETTINGS_KEY = "product_list_settings";
export const PRODUCT_GRID_COLS_COOKIE = "product_grid_cols";

export const DEFAULT_PRODUCT_PAGE_SIZE = 12;
export const MIN_PRODUCT_PAGE_SIZE = 4;
export const MAX_PRODUCT_PAGE_SIZE = 96;

export type ProductListMode = "pagination" | "infinite";

export type ProductListSettings = {
  mode: ProductListMode;
  pageSize: number;
};

export const DEFAULT_PRODUCT_LIST_SETTINGS: ProductListSettings = {
  mode: "pagination",
  pageSize: DEFAULT_PRODUCT_PAGE_SIZE,
};

export function normalizeProductPageSize(value: unknown): number {
  const parsed = typeof value === "number" ? value : Number(value);
  if (
    !Number.isInteger(parsed) ||
    parsed < MIN_PRODUCT_PAGE_SIZE ||
    parsed > MAX_PRODUCT_PAGE_SIZE
  ) {
    return DEFAULT_PRODUCT_PAGE_SIZE;
  }
  return parsed;
}

export function normalizeProductListSettings(
  value: unknown
): ProductListSettings {
  const raw = (value ?? {}) as Record<string, unknown>;
  return {
    mode: raw.mode === "infinite" ? "infinite" : "pagination",
    pageSize: normalizeProductPageSize(raw.pageSize),
  };
}
