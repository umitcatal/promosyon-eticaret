"use client";

import Image from "next/image";
import Link from "next/link";
import {
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
} from "motion/react";
import { useCallback, useEffect, useState } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";
import {
  DEFAULT_SLIDER_SETTINGS,
  normalizeSliderEffect,
  normalizeSliderOverlay,
  SLIDER_SPEED_DWELL_MS,
  SLIDER_SPEED_TRANSITION_SECONDS,
} from "@/lib/slider-effects";
import type {
  SliderEffect,
  SliderOverlay,
  SliderSettings,
  SliderTransition,
} from "@/lib/types";

export type Slide = {
  id: number;
  image_url: string;
  title: string | null;
  subtitle: string | null;
  link: string | null;
  effect: SliderEffect;
  overlay: SliderOverlay;
};

const RESET_SECONDS = 0.9;
const PARALLAX_RATIO = 0.015;

/* Banners are 2092x752 with the headline and its own CTA baked into the left
 * third, so the frame keeps the source ratio from `sm` up and anchors the crop
 * to the left on phones instead of slicing the headline away. */
const FRAME_CLASS =
  "relative aspect-[1.6/1] w-full overflow-hidden bg-ink sm:aspect-[2.78/1]";
const IMAGE_CLASS = "object-cover object-left sm:object-center";

type EffectMotion = {
  motion: boolean;
  animate?: {
    scale: number | number[];
    x?: string | string[];
    y?: string | string[];
    rotate?: number | number[];
  };
  className: string;
  transition?: { duration: number; ease: "linear" | "easeOut" };
  parallax?: boolean;
};

function effectMotion(
  effect: SliderEffect,
  isActive: boolean,
  reducedMotion: boolean,
  dwellSeconds: number
): EffectMotion {
  if (reducedMotion || effect === "none") {
    return { motion: false, className: "absolute inset-0" };
  }

  if (effect === "hover-zoom") {
    return {
      motion: false,
      className:
        "absolute inset-0 origin-center transition-transform duration-700 ease-out group-hover:scale-[1.05]",
    };
  }

  if (effect === "parallax") {
    return {
      motion: true,
      animate: { scale: isActive ? 1.07 : 1 },
      className: "absolute inset-0 origin-center",
      transition: {
        duration: isActive ? 0.6 : RESET_SECONDS,
        ease: "easeOut",
      },
      parallax: true,
    };
  }

  const transition = {
    duration: isActive ? dwellSeconds : RESET_SECONDS,
    ease: "linear" as const,
  };

  switch (effect) {
    case "zoom-out":
      return {
        motion: true,
        animate: { scale: isActive ? [1.06, 1] : 1.06 },
        className: "absolute inset-0 origin-left sm:origin-center",
        transition,
      };
    case "diagonal-zoom":
      return {
        motion: true,
        animate: isActive
          ? { scale: [1, 1.08], x: ["1.5%", "-1.5%"], y: ["1%", "-1%"] }
          : { scale: 1, x: "1.5%", y: "1%" },
        className: "absolute inset-0 origin-center",
        transition,
      };
    case "rotate-zoom":
      return {
        motion: true,
        animate: isActive
          ? { scale: [1.07, 1.13], rotate: [-1.2, 0] }
          : { scale: 1.07, rotate: -1.2 },
        className: "absolute inset-0 origin-center",
        transition,
      };
    case "pan-left":
      return {
        motion: true,
        animate: isActive
          ? { scale: [1.07, 1.07], x: ["1.5%", "-1.5%"] }
          : { scale: 1.07, x: "1.5%" },
        className: "absolute inset-0 origin-center",
        transition,
      };
    case "pan-right":
      return {
        motion: true,
        animate: isActive
          ? { scale: [1.07, 1.07], x: ["-1.5%", "1.5%"] }
          : { scale: 1.07, x: "-1.5%" },
        className: "absolute inset-0 origin-center",
        transition,
      };
    case "zoom-in":
    default:
      return {
        motion: true,
        animate: { scale: isActive ? [1, 1.06] : 1 },
        className: "absolute inset-0 origin-left sm:origin-center",
        transition,
      };
  }
}

type LayerMotion = {
  animate: {
    opacity?: number;
    scale?: number;
    clipPath?: string | string[];
  };
  transition: { duration: number; ease: "easeInOut" | "linear" };
  initial?: false;
};

function transitionLayer(
  transition: Exclude<SliderTransition, "slide">,
  isActive: boolean,
  isPrevious: boolean,
  seconds: number
): LayerMotion {
  if (transition === "fade") {
    return {
      animate: { opacity: isActive ? 1 : 0 },
      transition: { duration: seconds, ease: "easeInOut" },
      initial: false,
    };
  }

  if (transition === "zoom") {
    return {
      animate: {
        opacity: isActive ? 1 : 0,
        scale: isActive ? 1 : 1.06,
      },
      transition: { duration: seconds, ease: "easeInOut" },
      initial: false,
    };
  }

  if (isActive) {
    return {
      animate: { clipPath: ["inset(0 0% 0 100%)", "inset(0 0% 0 0%)"] },
      transition: { duration: seconds, ease: "linear" },
    };
  }

  return {
    animate: {
      clipPath: isPrevious ? "inset(0 0% 0 0%)" : "inset(0 0% 0 100%)",
    },
    transition: { duration: 0, ease: "linear" },
    initial: false,
  };
}

function SlideOverlay({ overlay }: { overlay: SliderOverlay }) {
  if (overlay === "vignette") {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(120%_120%_at_50%_50%,transparent_48%,rgba(0,0,0,0.5)_100%)]"
      />
    );
  }

  if (overlay === "gradient") {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[linear-gradient(90deg,rgba(0,0,0,0.55)_0%,rgba(0,0,0,0.18)_45%,rgba(0,0,0,0)_72%)]"
      />
    );
  }

  if (overlay === "grain") {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-25 mix-blend-overlay"
        style={{
          backgroundImage:
            "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix type='saturate' values='0'/%3E%3C/filter%3E%3Crect width='160' height='160' filter='url(%23n)'/%3E%3C/svg%3E\")",
          backgroundSize: "160px 160px",
        }}
      />
    );
  }

  return null;
}

export function Slider({
  slides,
  settings = DEFAULT_SLIDER_SETTINGS,
}: {
  slides: Slide[];
  settings?: SliderSettings;
}) {
  const [position, setPosition] = useState<{
    active: number;
    previous: number | null;
  }>({ active: 0, previous: null });
  const [paused, setPaused] = useState(false);
  const [failedSlides, setFailedSlides] = useState<number[]>([]);
  const reducedMotion = useReducedMotion() ?? false;

  const active = position.active;
  const previous = position.previous;
  const dwellMs = SLIDER_SPEED_DWELL_MS[settings.speed] ?? 6000;
  const transitionSeconds =
    SLIDER_SPEED_TRANSITION_SECONDS[settings.speed] ?? 0.7;
  const dwellSeconds = dwellMs / 1000;
  const stackedTransition =
    settings.transition === "slide" ? null : settings.transition;

  const parallaxX = useMotionValue(0);
  const parallaxY = useMotionValue(0);
  const parallaxSpringX = useSpring(parallaxX, {
    stiffness: 140,
    damping: 20,
    mass: 0.4,
  });
  const parallaxSpringY = useSpring(parallaxY, {
    stiffness: 140,
    damping: 20,
    mass: 0.4,
  });
  const hasParallax = slides.some(
    (slide) => normalizeSliderEffect(slide.effect) === "parallax"
  );

  const go = useCallback(
    (index: number) => {
      setPosition((current) => ({
        active: (index + slides.length) % slides.length,
        previous: current.active,
      }));
    },
    [slides.length]
  );

  useEffect(() => {
    if (slides.length < 2 || paused) return;
    const timer = setInterval(() => {
      setPosition((current) => ({
        active: (current.active + 1) % slides.length,
        previous: current.active,
      }));
    }, dwellMs);
    return () => clearInterval(timer);
  }, [dwellMs, paused, slides.length]);

  useEffect(() => {
    parallaxX.set(0);
    parallaxY.set(0);
  }, [active, parallaxX, parallaxY]);

  function handlePointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    if (!hasParallax || reducedMotion) return;
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const nx = Math.max(
      -1,
      Math.min(1, ((event.clientX - rect.left) / rect.width) * 2 - 1)
    );
    const ny = Math.max(
      -1,
      Math.min(1, ((event.clientY - rect.top) / rect.height) * 2 - 1)
    );
    parallaxX.set(nx * -rect.width * PARALLAX_RATIO);
    parallaxY.set(ny * -rect.height * PARALLAX_RATIO);
  }

  function resetParallax() {
    parallaxX.set(0);
    parallaxY.set(0);
  }

  function renderVisual(slide: Slide, isActive: boolean, index: number) {
    const effect = normalizeSliderEffect(slide.effect);
    const overlay = normalizeSliderOverlay(slide.overlay);

    if (failedSlides.includes(slide.id)) {
      return (
        <div className="absolute inset-0 bg-[radial-gradient(120%_120%_at_15%_10%,#1b2a22_0%,#14130f_60%)]" />
      );
    }

    const motionProps = effectMotion(
      effect,
      isActive,
      reducedMotion,
      dwellSeconds
    );
    const image = (
      <Image
        alt={slide.title ?? "Promosyon ürünleri"}
        className={IMAGE_CLASS}
        fill
        fetchPriority={index === 0 ? "high" : "low"}
        loading={index === 0 ? undefined : "eager"}
        onError={() =>
          setFailedSlides((list) =>
            list.includes(slide.id) ? list : [...list, slide.id]
          )
        }
        priority={index === 0}
        sizes="(max-width: 640px) 100vw, 1280px"
        src={slide.image_url}
      />
    );

    const visual = motionProps.motion ? (
      <motion.div
        animate={motionProps.animate}
        className={motionProps.className}
        style={
          motionProps.parallax
            ? { x: parallaxSpringX, y: parallaxSpringY }
            : undefined
        }
        transition={motionProps.transition}
      >
        {image}
      </motion.div>
    ) : (
      <div className={motionProps.className}>{image}</div>
    );

    return (
      <>
        {visual}
        <SlideOverlay overlay={overlay} />
      </>
    );
  }

  function renderSlide(slide: Slide, isActive: boolean, index: number) {
    const visual = renderVisual(slide, isActive, index);
    if (!slide.link) return visual;

    return (
      <Link
        aria-label={slide.title ?? `${index + 1}. slayt`}
        className="absolute inset-0 block"
        href={slide.link}
        tabIndex={isActive ? undefined : -1}
      >
        {visual}
      </Link>
    );
  }

  return (
    <section
      aria-label="Öne çıkan koleksiyonlar"
      aria-roledescription="carousel"
      className="w-full overflow-hidden rounded-sm border border-line bg-paper"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <div
        className={FRAME_CLASS}
        onPointerLeave={resetParallax}
        onPointerMove={handlePointerMove}
      >
        {stackedTransition === null ? (
          <motion.div
            animate={{ x: `-${active * 100}%` }}
            className="absolute inset-0 flex"
            initial={false}
            transition={{
              duration: transitionSeconds,
              ease: [0.16, 1, 0.3, 1],
            }}
          >
            {slides.map((slide, index) => {
              const isActive = index === active;
              return (
                <div
                  aria-hidden={!isActive}
                  className={`group relative h-full w-full shrink-0 overflow-hidden ${
                    isActive ? "" : "pointer-events-none"
                  }`}
                  key={slide.id}
                >
                  {renderSlide(slide, isActive, index)}
                </div>
              );
            })}
          </motion.div>
        ) : (
          slides.map((slide, index) => {
            const isActive = index === active;
            const isPrevious = index === previous;
            const layer = transitionLayer(
              stackedTransition,
              isActive,
              isPrevious,
              transitionSeconds
            );
            return (
              <motion.div
                animate={layer.animate}
                aria-hidden={!isActive}
                className="group absolute inset-0 overflow-hidden"
                initial={layer.initial}
                key={slide.id}
                style={{
                  pointerEvents: isActive ? "auto" : "none",
                  zIndex: isActive ? 2 : isPrevious ? 1 : 0,
                }}
                transition={layer.transition}
              >
                {renderSlide(slide, isActive, index)}
              </motion.div>
            );
          })
        )}
      </div>

      {slides.length > 1 ? (
        <div className="flex items-center gap-4 border-t border-line px-4 py-2.5 sm:px-5">
          <span className="font-mono text-[10px] tracking-[0.16em] text-ink-muted">
            {String(active + 1).padStart(2, "0")} /{" "}
            {String(slides.length).padStart(2, "0")}
          </span>
          <div className="flex flex-1 gap-1.5">
            {slides.map((slide, index) => (
              <button
                aria-current={index === active}
                aria-label={`${index + 1}. görsele git`}
                className="group relative h-0.5 flex-1 overflow-hidden bg-ink/12"
                key={slide.id}
                onClick={() => go(index)}
                type="button"
              >
                <span className="absolute inset-0 bg-ink/0 transition-colors group-hover:bg-ink/20" />
                {index === active ? (
                  <motion.span
                    animate={{ scaleX: 1 }}
                    className="absolute inset-0 origin-left bg-brass-500"
                    initial={{ scaleX: 0 }}
                    key={`fill-${slide.id}-${paused ? "p" : "r"}`}
                    transition={{
                      duration: paused ? 0 : dwellSeconds,
                      ease: "linear",
                    }}
                  />
                ) : null}
              </button>
            ))}
          </div>
          <div className="flex gap-1.5">
            <button
              aria-label="Önceki görsel"
              className="flex size-8 items-center justify-center rounded-sm border border-line text-ink-muted transition-colors hover:border-ink hover:text-ink"
              onClick={() => go(active - 1)}
              type="button"
            >
              <svg
                aria-hidden="true"
                className="size-3.5"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                viewBox="0 0 24 24"
              >
                <path d="m15 6-6 6 6 6" strokeLinecap="round" />
              </svg>
            </button>
            <button
              aria-label="Sonraki görsel"
              className="flex size-8 items-center justify-center rounded-sm border border-line text-ink-muted transition-colors hover:border-ink hover:text-ink"
              onClick={() => go(active + 1)}
              type="button"
            >
              <svg
                aria-hidden="true"
                className="size-3.5"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                viewBox="0 0 24 24"
              >
                <path d="m9 6 6 6-6 6" strokeLinecap="round" />
              </svg>
            </button>
          </div>
        </div>
      ) : null}
    </section>
  );
}

export function HeroFallback() {
  return (
    <section className="relative overflow-hidden rounded-sm border border-line bg-ink px-6 py-16 sm:px-12 sm:py-24 lg:px-16">
      <div
        aria-hidden="true"
        className="absolute inset-0 opacity-70"
        style={{
          backgroundImage:
            "radial-gradient(90% 70% at 82% 18%, rgba(217,180,91,0.16) 0%, rgba(20,19,15,0) 60%), radial-gradient(70% 60% at 10% 90%, rgba(37,106,78,0.28) 0%, rgba(20,19,15,0) 65%)",
        }}
      />
      <div className="relative max-w-3xl">
        <p className="eyebrow text-brass-300">Kurumsal Promosyon Ürünleri</p>
        <h1 className="mt-5 font-display text-[2.1rem] leading-[1.02] font-semibold text-paper sm:text-5xl lg:text-[4rem]">
          Markanızı
          <span className="block text-brass-200 italic">binlerce ürüne</span>
          taşıyın.
        </h1>
        <p className="mt-6 max-w-lg text-sm leading-7 text-paper/70 sm:text-base">
          Kalemden teknolojiye, çantadan kupaya yüzlerce promosyon ürünü.
          Kurumsal baskı ve özelleştirme için koleksiyonumuza göz atın.
        </p>
        <div className="mt-9 flex flex-wrap items-center gap-6">
          <Link
            className="inline-flex items-center gap-3 rounded-sm bg-paper px-6 py-3 text-sm font-semibold text-ink transition-colors hover:bg-brass-200"
            href="#kategoriler"
          >
            Kategorileri İnceleyin
          </Link>
          <Link
            className="inline-flex items-center gap-2 border-b border-paper/30 pb-1 text-[11px] font-semibold uppercase tracking-[0.22em] text-paper/80 transition-colors hover:border-brass-300 hover:text-brass-200"
            href="/urunler"
          >
            Tüm Ürünler
            <span aria-hidden="true">→</span>
          </Link>
        </div>
      </div>
    </section>
  );
}
