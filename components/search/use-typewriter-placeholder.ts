"use client";

import { useEffect, useState } from "react";
import {
  FALLBACK_SEARCH_PLACEHOLDER,
  type SearchPlaceholderSettings,
} from "@/lib/search-placeholder";

const TYPE_MS = 80;
const DELETE_MS = 40;
const HOLD_MS = 1600;
const GAP_MS = 400;

type AnimState = {
  hintsKey: string;
  index: number;
  text: string;
  deleting: boolean;
};

export function useTypewriterPlaceholder({
  enabled,
  hints,
}: SearchPlaceholderSettings): string {
  const hintsKey = hints.join("\u0001");
  const [anim, setAnim] = useState<AnimState>(() => ({
    hintsKey,
    index: 0,
    text: hints[0] ?? "",
    deleting: false,
  }));
  const [reducedMotion, setReducedMotion] = useState(false);

  let current = anim;
  if (anim.hintsKey !== hintsKey) {
    current = { hintsKey, index: 0, text: hints[0] ?? "", deleting: false };
    setAnim(current);
  }
  const { index, text, deleting } = current;

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    if (!enabled || reducedMotion || hints.length === 0) return;

    const active = hints[index % hints.length] ?? "";
    let timer: number;

    if (deleting) {
      timer =
        text.length === 0
          ? window.setTimeout(
              () =>
                setAnim((state) => ({
                  ...state,
                  deleting: false,
                  index: (state.index + 1) % hints.length,
                })),
              GAP_MS
            )
          : window.setTimeout(
              () =>
                setAnim((state) => ({
                  ...state,
                  text: active.slice(0, Math.max(0, state.text.length - 1)),
                })),
              DELETE_MS
            );
    } else if (text === active) {
      timer = window.setTimeout(
        () => setAnim((state) => ({ ...state, deleting: true })),
        HOLD_MS
      );
    } else {
      timer = window.setTimeout(
        () =>
          setAnim((state) => ({
            ...state,
            text: active.slice(0, state.text.length + 1),
          })),
        TYPE_MS
      );
    }

    return () => window.clearTimeout(timer);
  }, [deleting, enabled, hints, index, reducedMotion, text]);

  if (!enabled || hints.length === 0) return FALLBACK_SEARCH_PLACEHOLDER;
  if (reducedMotion) return hints[0];
  return text;
}
