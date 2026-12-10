export const SEARCH_PLACEHOLDER_SETTING_KEY = "search_placeholder";

export const SEARCH_HINT_MAX_COUNT = 8;
export const SEARCH_HINT_MAX_LENGTH = 60;

export const DEFAULT_SEARCH_HINTS = [
  "Ürün ara",
  "Kategori ara",
  "Kod ile ürün ara",
];

export const FALLBACK_SEARCH_PLACEHOLDER = "Ürün, kategori veya kod ara";

export type SearchPlaceholderSettings = {
  enabled: boolean;
  hints: string[];
};

export function defaultSearchPlaceholderSettings(): SearchPlaceholderSettings {
  return { enabled: true, hints: [...DEFAULT_SEARCH_HINTS] };
}

export function normalizeSearchHints(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];

  const seen = new Set<string>();
  const hints: string[] = [];

  for (const item of raw) {
    if (typeof item !== "string") continue;
    const hint = item
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, SEARCH_HINT_MAX_LENGTH);
    if (!hint) continue;
    const dedupeKey = hint.toLocaleLowerCase("tr-TR");
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);
    hints.push(hint);
    if (hints.length >= SEARCH_HINT_MAX_COUNT) break;
  }

  return hints;
}

export function normalizeSearchPlaceholderSettings(
  value: unknown
): SearchPlaceholderSettings | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;

  const record = value as { enabled?: unknown; hints?: unknown };
  const hints = normalizeSearchHints(record.hints);

  return {
    enabled: record.enabled !== false,
    hints: hints.length > 0 ? hints : [...DEFAULT_SEARCH_HINTS],
  };
}

export function parseSearchHintsText(
  raw: string
): { hints: string[] } | { error: string } {
  const lines = raw
    .split(/\r?\n/)
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter((line) => line.length > 0);

  if (lines.length > SEARCH_HINT_MAX_COUNT) {
    return {
      error: `En fazla ${SEARCH_HINT_MAX_COUNT} arama metni girebilirsiniz.`,
    };
  }
  if (lines.some((line) => line.length > SEARCH_HINT_MAX_LENGTH)) {
    return {
      error: `Her arama metni en fazla ${SEARCH_HINT_MAX_LENGTH} karakter olabilir.`,
    };
  }

  return { hints: normalizeSearchHints(lines) };
}
