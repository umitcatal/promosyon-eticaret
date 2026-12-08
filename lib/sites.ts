const FALLBACK_SITE_IDS = [1, 2];

let idsCache: number[] | null = null;
let hostMapCache: Map<string, number> | null = null;
let urlMapCache: Map<number, string> | null = null;

function parsePositiveInt(value: string | undefined): number | null {
  const parsed = Number.parseInt(String(value ?? "").trim(), 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

export function getSiteIds(): number[] {
  if (idsCache) return idsCache;

  const raw = process.env.SITE_IDS?.trim();
  const parsed = raw
    ? raw
        .split(",")
        .map((entry) => parsePositiveInt(entry))
        .filter((id): id is number => id !== null)
    : [];

  idsCache = parsed.length
    ? [...new Set(parsed)].sort((a, b) => a - b)
    : [...FALLBACK_SITE_IDS];

  return idsCache;
}

export function getDefaultSiteId(): number {
  const ids = getSiteIds();
  const configured = parsePositiveInt(process.env.DEFAULT_SITE_ID);
  return configured !== null && ids.includes(configured) ? configured : ids[0];
}

export function parseSiteId(
  value: string | number | null | undefined
): number | null {
  const parsed = parsePositiveInt(String(value ?? ""));
  return parsed !== null && getSiteIds().includes(parsed) ? parsed : null;
}

export function normalizeHost(host: string): string {
  return host
    .trim()
    .toLowerCase()
    .replace(/:\d+$/, "")
    .replace(/\.$/, "")
    .replace(/^www\./, "");
}

function getHostMap(): Map<string, number> {
  if (hostMapCache) return hostMapCache;

  const map = new Map<string, number>();
  const raw = process.env.SITE_HOSTS?.trim();
  if (raw) {
    for (const entry of raw.split(",")) {
      const match = entry.trim().match(/^(.+?)\s*[:=]\s*(\d+)$/);
      if (!match) continue;
      const host = normalizeHost(match[1]);
      const id = parsePositiveInt(match[2]);
      if (host && id !== null && getSiteIds().includes(id)) {
        map.set(host, id);
      }
    }
  }

  hostMapCache = map;
  return map;
}

export function getSiteHosts(siteId: number): string[] {
  const hosts: string[] = [];
  for (const [host, id] of getHostMap()) {
    if (id === siteId) hosts.push(host);
  }
  return hosts;
}

export function resolveSiteIdByHost(
  hostHeader: string | null | undefined
): number {  const hosts = String(hostHeader ?? "")
    .split(",")
    .map((host) => normalizeHost(host))
    .filter(Boolean);

  const map = getHostMap();
  for (const host of hosts) {
    const id = map.get(host);
    if (id !== undefined) return id;
  }

  return getDefaultSiteId();
}

export function hasConfiguredHosts(): boolean {
  return getHostMap().size > 0;
}

export function isConfiguredHost(
  hostHeader: string | null | undefined
): boolean {
  const map = getHostMap();
  if (map.size === 0) return false;

  return String(hostHeader ?? "")
    .split(",")
    .map((host) => normalizeHost(host))
    .some((host) => map.has(host));
}

export function isLoopbackHost(
  hostHeader: string | null | undefined
): boolean {
  const first = String(hostHeader ?? "").split(",")[0] ?? "";
  const host = normalizeHost(first);
  return (
    host === "localhost" ||
    host === "::1" ||
    host === "[::1]" ||
    /^127\./.test(host) ||
    host === "0.0.0.0"
  );
}

/**
 * Production'da her site için alan adı ve mutlak URL bekler. Eksik yapılandırma
 * canonical/sitemap adreslerini localhost'a düşürdüğü için boot'ta görünür
 * şekilde raporlanır; istekler bu yüzden düşürülmez.
 */
export function validateSiteConfiguration(): string[] {
  if (process.env.NODE_ENV !== "production") return [];

  const problems: string[] = [];
  const hostIds = new Set(getHostMap().values());
  const urlIds = new Set(getUrlMap().keys());

  for (const id of getSiteIds()) {
    if (!urlIds.has(id)) {
      problems.push(
        `SITE_URLS: site ${id} için mutlak adres yok; canonical ve sitemap yerel adrese düşer.`
      );
    }
    if (!hostIds.has(id)) {
      problems.push(
        `SITE_HOSTS: site ${id} için alan adı yok; bu site varsayılan siteye düşer.`
      );
    }
  }

  return problems;
}

function getUrlMap(): Map<number, string> {
  if (urlMapCache) return urlMapCache;

  const map = new Map<number, string>();
  const raw = process.env.SITE_URLS?.trim();
  if (raw) {
    for (const entry of raw.split(",")) {
      const match = entry.trim().match(/^(\d+)\s*[:=]\s*(.+)$/);
      if (!match) continue;
      const id = parsePositiveInt(match[1]);
      const url = match[2].trim().replace(/\/+$/, "");
      if (id !== null && url && getSiteIds().includes(id)) {
        map.set(id, url);
      }
    }
  }

  urlMapCache = map;
  return map;
}

export function getSiteBaseUrl(id: number): string {
  const configured = getUrlMap().get(id);
  if (configured) return configured;

  if (id === getDefaultSiteId()) {
    return (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(
      /\/+$/,
      ""
    );
  }

  return `http://localhost:${process.env.PORT ?? "3000"}`;
}
