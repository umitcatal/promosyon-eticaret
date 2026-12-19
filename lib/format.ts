export function formatPrice(value: number | null | undefined): string | null {
  if (value === null || value === undefined) return null;
  return new Intl.NumberFormat("tr-TR", {
    style: "currency",
    currency: "TRY",
    maximumFractionDigits: 2,
  }).format(value);
}

export function parseSqliteDate(value: string): Date {
  if (value.includes("T")) return new Date(value);
  return new Date(`${value.replace(" ", "T")}Z`);
}

export function formatDateTime(value: string): string {
  return new Intl.DateTimeFormat("tr-TR", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(parseSqliteDate(value));
}

export function formatDate(value: string): string {
  return new Intl.DateTimeFormat("tr-TR", {
    dateStyle: "long",
  }).format(parseSqliteDate(value));
}

const DATA_UPDATE_NOTE_SUFFIX =
  /(?:\s|&nbsp;|<br\s*\/?>)*Son veri güncelleme:\s*\d{2}[-./]\d{2}[-./]\d{4}(?:\s+\d{2}:\d{2}(?::\d{2})?)?\s*$/i;

export function stripDataUpdateNote(raw: string | null | undefined): string {
  if (!raw) return "";
  return raw
    .replace(DATA_UPDATE_NOTE_SUFFIX, "")
    .replace(/(?:<br\s*\/?>\s*)+$/i, "")
    .trim();
}

export function formatDataUpdateTimestamp(
  value: string | null | undefined
): string | null {
  if (!value) return null;
  const date = parseSqliteDate(value);
  if (Number.isNaN(date.getTime())) return null;
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Istanbul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((item) => item.type === type)?.value ?? "";
  return `${part("day")}-${part("month")}-${part("year")} ${part("hour")}:${part("minute")}:${part("second")}`;
}

export function firstImage(imagesJson: string | null | undefined): string | null {
  if (!imagesJson) return null;
  try {
    const images = JSON.parse(imagesJson) as unknown;
    if (!Array.isArray(images)) return null;
    const first = images.find(
      (image): image is string => typeof image === "string" && image.length > 0
    );
    return first ?? null;
  } catch {
    return null;
  }
}

export function parseImages(imagesJson: string | null | undefined): string[] {
  if (!imagesJson) return [];
  try {
    const images = JSON.parse(imagesJson) as unknown;
    if (!Array.isArray(images)) return [];
    return images.filter(
      (image): image is string => typeof image === "string" && image.length > 0
    );
  } catch {
    return [];
  }
}

export function descriptionToText(raw: string | null | undefined): string {
  const cleaned = stripDataUpdateNote(raw);
  if (!cleaned) return "";
  return cleaned
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
