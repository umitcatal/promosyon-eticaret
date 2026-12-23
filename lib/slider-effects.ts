import type {
  SliderEffect,
  SliderOverlay,
  SliderSettings,
  SliderSpeed,
  SliderTransition,
} from "./types";

export const SLIDER_EFFECTS: readonly SliderEffect[] = [
  "zoom-in",
  "zoom-out",
  "diagonal-zoom",
  "rotate-zoom",
  "pan-left",
  "pan-right",
  "parallax",
  "hover-zoom",
  "none",
];

export const DEFAULT_SLIDER_EFFECT: SliderEffect = "zoom-in";

export const SLIDER_EFFECT_OPTIONS: readonly {
  value: SliderEffect;
  label: string;
}[] = [
  { value: "zoom-in", label: "Yakınlaşma" },
  { value: "zoom-out", label: "Uzaklaşma" },
  { value: "diagonal-zoom", label: "Çapraz yakınlaşma" },
  { value: "rotate-zoom", label: "Hafif dönme" },
  { value: "pan-left", label: "Sola kayma" },
  { value: "pan-right", label: "Sağa kayma" },
  { value: "parallax", label: "Fare paralaks" },
  { value: "hover-zoom", label: "Hover'da yakınlaşma" },
  { value: "none", label: "Efekt yok" },
];

export const SLIDER_OVERLAYS: readonly SliderOverlay[] = [
  "none",
  "vignette",
  "gradient",
  "grain",
];

export const SLIDER_OVERLAY_OPTIONS: readonly {
  value: SliderOverlay;
  label: string;
}[] = [
  { value: "none", label: "Yok" },
  { value: "vignette", label: "Vignette" },
  { value: "gradient", label: "Karartma gradyanı" },
  { value: "grain", label: "Grain" },
];

export const DEFAULT_SLIDER_OVERLAY: SliderOverlay = "none";

export const SLIDER_TRANSITIONS: readonly SliderTransition[] = [
  "slide",
  "fade",
  "wipe",
  "zoom",
];

export const SLIDER_TRANSITION_OPTIONS: readonly {
  value: SliderTransition;
  label: string;
  description: string;
}[] = [
  {
    value: "slide",
    label: "Yatay kaydırma",
    description: "Slaytlar yana kayarak geçer.",
  },
  {
    value: "fade",
    label: "Çapraz geçiş",
    description: "Yeni slayt belirerek öncekinin üzerine biner.",
  },
  {
    value: "wipe",
    label: "Maske / perde",
    description: "Yeni slayt sağdan sola açılarak görünür.",
  },
  {
    value: "zoom",
    label: "Zoom geçişi",
    description: "Yeni slayt hafif büyüyerek yaklaşır.",
  },
];

export const SLIDER_SPEEDS: readonly SliderSpeed[] = ["slow", "normal", "fast"];

export const SLIDER_SPEED_OPTIONS: readonly {
  value: SliderSpeed;
  label: string;
}[] = [
  { value: "slow", label: "Yavaş (8 sn)" },
  { value: "normal", label: "Normal (6 sn)" },
  { value: "fast", label: "Hızlı (4 sn)" },
];

export const SLIDER_SPEED_DWELL_MS: Record<SliderSpeed, number> = {
  slow: 8000,
  normal: 6000,
  fast: 4000,
};

export const SLIDER_SPEED_TRANSITION_SECONDS: Record<SliderSpeed, number> = {
  slow: 1,
  normal: 0.7,
  fast: 0.45,
};

export const SLIDER_SETTINGS_KEY = "slider_settings";

export const DEFAULT_SLIDER_SETTINGS: SliderSettings = {
  transition: "slide",
  speed: "normal",
};

const EFFECT_SET = new Set<string>(SLIDER_EFFECTS);
const OVERLAY_SET = new Set<string>(SLIDER_OVERLAYS);
const TRANSITION_SET = new Set<string>(SLIDER_TRANSITIONS);
const SPEED_SET = new Set<string>(SLIDER_SPEEDS);

export function isSliderEffect(value: unknown): value is SliderEffect {
  return typeof value === "string" && EFFECT_SET.has(value);
}

export function isSliderOverlay(value: unknown): value is SliderOverlay {
  return typeof value === "string" && OVERLAY_SET.has(value);
}

export function isSliderTransition(
  value: unknown
): value is SliderTransition {
  return typeof value === "string" && TRANSITION_SET.has(value);
}

export function isSliderSpeed(value: unknown): value is SliderSpeed {
  return typeof value === "string" && SPEED_SET.has(value);
}

export function normalizeSliderEffect(value: unknown): SliderEffect {
  return isSliderEffect(value) ? value : DEFAULT_SLIDER_EFFECT;
}

export function normalizeSliderOverlay(value: unknown): SliderOverlay {
  return isSliderOverlay(value) ? value : DEFAULT_SLIDER_OVERLAY;
}

export function normalizeSliderSettings(input: unknown): SliderSettings {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { ...DEFAULT_SLIDER_SETTINGS };
  }

  const record = input as { transition?: unknown; speed?: unknown };
  return {
    transition: isSliderTransition(record.transition)
      ? record.transition
      : DEFAULT_SLIDER_SETTINGS.transition,
    speed: isSliderSpeed(record.speed)
      ? record.speed
      : DEFAULT_SLIDER_SETTINGS.speed,
  };
}

export function sliderEffectLabel(effect: unknown): string {
  const normalized = normalizeSliderEffect(effect);
  return (
    SLIDER_EFFECT_OPTIONS.find((option) => option.value === normalized)
      ?.label ?? SLIDER_EFFECT_OPTIONS[0].label
  );
}

export function sliderOverlayLabel(overlay: unknown): string {
  const normalized = normalizeSliderOverlay(overlay);
  return (
    SLIDER_OVERLAY_OPTIONS.find((option) => option.value === normalized)
      ?.label ?? SLIDER_OVERLAY_OPTIONS[0].label
  );
}
