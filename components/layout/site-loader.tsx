"use client";

import { useEffect, useRef, useState } from "react";

type SiteLoaderProps = {
  logoUrl: string | null;
  siteName: string;
};

type LoaderPhase = "active" | "fading" | "done";

const MIN_VISIBLE_MS = 900;
const FADE_MS = 550;
const MAX_WAIT_MS = 6000;

export function SiteLoader({ logoUrl, siteName }: SiteLoaderProps) {
  const [phase, setPhase] = useState<LoaderPhase>("active");
  const mountedAt = useRef(0);

  useEffect(() => {
    mountedAt.current = performance.now();
    let cancelled = false;
    let exiting = false;
    let fadeTimer: number | undefined;
    let maxTimer: number | undefined;

    const beginExit = () => {
      if (cancelled || exiting) return;
      exiting = true;
      if (maxTimer) window.clearTimeout(maxTimer);
      const elapsed = performance.now() - mountedAt.current;
      fadeTimer = window.setTimeout(() => {
        if (cancelled) return;
        setPhase("fading");
        fadeTimer = window.setTimeout(() => {
          if (!cancelled) setPhase("done");
        }, FADE_MS);
      }, Math.max(0, MIN_VISIBLE_MS - elapsed));
    };

    if (document.readyState === "complete") {
      beginExit();
    } else {
      window.addEventListener("load", beginExit, { once: true });
      // Takılı kalan harici bir kaynak perdeyi kilitlemesin.
      maxTimer = window.setTimeout(beginExit, MAX_WAIT_MS);
    }

    return () => {
      cancelled = true;
      window.removeEventListener("load", beginExit);
      if (fadeTimer) window.clearTimeout(fadeTimer);
      if (maxTimer) window.clearTimeout(maxTimer);
    };
  }, []);

  if (phase === "done") return null;

  return (
    <div
      aria-live="polite"
      className="site-loader"
      data-phase={phase}
      role="status"
    >
      <span aria-hidden="true" className="site-loader__glow" />
      <div className="site-loader__logo">
        {logoUrl ? (
          // Optimizer turu beklemeden anında çizilsin.
          // eslint-disable-next-line @next/next/no-img-element
          <img alt="" decoding="async" src={logoUrl} />
        ) : (
          <span className="site-loader__wordmark font-display">
            {siteName}
          </span>
        )}
      </div>
      <span aria-hidden="true" className="site-loader__bar">
        <span className="site-loader__bar-fill" />
      </span>
      <span className="sr-only">Site yükleniyor…</span>
      <noscript>
        <style>{".site-loader{display:none!important}"}</style>
      </noscript>
    </div>
  );
}
