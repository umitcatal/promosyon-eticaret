export type ProductAffixMode = "prefix" | "suffix";

export type ProductAffixSettings = {
  affix: string;
  mode: ProductAffixMode;
};

export const PRODUCT_AFFIX_SETTING_KEY = "product_affix";

export const DEFAULT_PRODUCT_AFFIX_SETTINGS: ProductAffixSettings = {
  affix: "",
  mode: "prefix",
};

export function normalizeProductAffixSettings(
  value: unknown
): ProductAffixSettings | null {
  if (typeof value !== "object" || value === null) return null;

  const candidate = value as Record<string, unknown>;
  if (
    typeof candidate.affix !== "string" ||
    (candidate.mode !== "prefix" && candidate.mode !== "suffix")
  ) {
    return null;
  }

  const trimmedAffix = candidate.affix.trim();
  if (
    trimmedAffix &&
    (!/^[A-Za-z0-9]{1,12}$/.test(trimmedAffix) || trimmedAffix.length > 12)
  ) {
    return null;
  }

  return {
    affix: trimmedAffix.toUpperCase(),
    mode: candidate.mode,
  };
}

export function formatProductCode(
  code: string,
  settings: ProductAffixSettings
): string {
  const baseCode = code.trim();
  if (!baseCode || !settings.affix) return code;

  return settings.mode === "suffix"
    ? `${baseCode}-${settings.affix}`
    : `${settings.affix}-${baseCode}`;
}

function startsWithStandaloneCode(name: string, code: string): boolean {
  if (!code || name.length < code.length) return false;
  if (name.slice(0, code.length).toLocaleLowerCase("tr") !== code.toLocaleLowerCase("tr")) {
    return false;
  }
  return name.length === code.length || /\s/.test(name[code.length]);
}

export function formatProductName(
  name: string,
  canonicalCode: string,
  settings: ProductAffixSettings
): string {
  if (!settings.affix || !canonicalCode.trim()) return name;

  const formattedCode = formatProductCode(canonicalCode, settings);
  if (startsWithStandaloneCode(name, formattedCode)) return name;

  const baseCode = canonicalCode.trim();
  if (startsWithStandaloneCode(name, baseCode)) {
    return `${formattedCode}${name.slice(baseCode.length)}`;
  }

  return `${formattedCode} ${name}`;
}

export function formatProductIdentity(
  name: string,
  canonicalCode: string,
  settings: ProductAffixSettings
): { code: string; name: string } {
  const code = formatProductCode(canonicalCode, settings);
  return {
    code,
    name: formatProductName(name, canonicalCode, settings),
  };
}
