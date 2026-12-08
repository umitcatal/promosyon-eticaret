export type SiteCacheScope =
  | "pages"
  | "menu"
  | "slider"
  | "homepage"
  | "catalog"
  | "collections"
  | "references"
  | "settings";

export function siteTag(siteId: number, scope: SiteCacheScope): string {
  return `site-${siteId}:${scope}`;
}
