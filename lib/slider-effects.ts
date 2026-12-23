import type { SliderEffect } from "./types";

export const SLIDER_EFFECTS: readonly SliderEffect[] = [
  "zoom-in",
  "zoom-out",
  "pan-left",
  "pan-right",
  "none",
];

export const DEFAULT_SLIDER_EFFECT: SliderEffect = "zoom-in";

export const SLIDER_EFFECT_OPTIONS: readonly {
  value: SliderEffect;
  label: string;
}[] = [
  { value: "zoom-in", label: "Yakınlaşma" },
  { value: "zoom-out", label: "Uzaklaşma" },
  { value: "pan-left", label: "Sola kayma" },
  { value: "pan-right", label: "Sağa kayma" },
  { value: "none", label: "Efekt yok" },
];

const EFFECT_SET = new Set<string>(SLIDER_EFFECTS);

export function isSliderEffect(value: unknown): value is SliderEffect {
  return typeof value === "string" && EFFECT_SET.has(value);
}

export function normalizeSliderEffect(value: unknown): SliderEffect {
  return isSliderEffect(value) ? value : DEFAULT_SLIDER_EFFECT;
}

export function sliderEffectLabel(effect: unknown): string {
  const normalized = normalizeSliderEffect(effect);
  return (
    SLIDER_EFFECT_OPTIONS.find((option) => option.value === normalized)
      ?.label ?? SLIDER_EFFECT_OPTIONS[0].label
  );
}
