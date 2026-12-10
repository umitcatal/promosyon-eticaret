import { getSiteSetting } from "./site-settings";
import {
  SEARCH_PLACEHOLDER_SETTING_KEY,
  defaultSearchPlaceholderSettings,
  normalizeSearchPlaceholderSettings,
  type SearchPlaceholderSettings,
} from "./search-placeholder";

export function readSearchPlaceholderSettings(
  siteId: number
): SearchPlaceholderSettings {
  const raw = getSiteSetting(siteId, SEARCH_PLACEHOLDER_SETTING_KEY);
  if (!raw) return defaultSearchPlaceholderSettings();

  try {
    return (
      normalizeSearchPlaceholderSettings(JSON.parse(raw)) ??
      defaultSearchPlaceholderSettings()
    );
  } catch {
    return defaultSearchPlaceholderSettings();
  }
}
