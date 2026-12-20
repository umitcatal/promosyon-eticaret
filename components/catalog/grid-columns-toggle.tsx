"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { GridColumns } from "@/components/catalog/product-card";
import { PRODUCT_GRID_COLS_COOKIE } from "@/lib/product-list-settings";

function ColumnsIcon({ columns }: { columns: GridColumns }) {
  const bars =
    columns === 5
      ? [0, 3.5, 7, 10.5, 14].map((x) => ({ x, width: 2 }))
      : [0, 4.5, 9, 13.5].map((x) => ({ x, width: 2.5 }));

  return (
    <svg
      aria-hidden="true"
      className="size-3.5"
      fill="currentColor"
      viewBox="0 0 16 16"
    >
      {bars.map((bar) => (
        <rect
          height="16"
          key={bar.x}
          rx="0.5"
          width={bar.width}
          x={bar.x}
          y="0"
        />
      ))}
    </svg>
  );
}

export function GridColumnsToggle({ columns }: { columns: GridColumns }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [selected, setSelected] = useState<GridColumns>(columns);
  const [prevColumns, setPrevColumns] = useState<GridColumns>(columns);

  // Sunucudan gelen yeni değer (cookie sonrası refresh) ile yerel seçimi eşitle.
  if (prevColumns !== columns) {
    setPrevColumns(columns);
    setSelected(columns);
  }

  function choose(next: GridColumns) {
    if (next === selected) return;
    setSelected(next);
    document.cookie = `${PRODUCT_GRID_COLS_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
    startTransition(() => router.refresh());
  }

  const baseClass =
    "flex items-center justify-center rounded-[2px] p-1.5 transition-colors disabled:opacity-50";
  const activeClass = "bg-ink text-paper";
  const idleClass = "text-ink-muted hover:text-ink";

  return (
    <div className="flex items-center gap-3">
      <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-ink-muted">
        Görünüm
      </span>
      <div
        aria-label="Izgara sütun sayısı"
        className="flex items-center gap-0.5 rounded-sm border border-line bg-paper p-0.5"
        role="group"
      >
        <button
          aria-label="4 sütunlu görünüm"
          aria-pressed={selected === 4}
          className={`${baseClass} ${selected === 4 ? activeClass : idleClass}`}
          disabled={isPending}
          onClick={() => choose(4)}
          title="4'lü görünüm"
          type="button"
        >
          <ColumnsIcon columns={4} />
        </button>
        <button
          aria-label="5 sütunlu görünüm"
          aria-pressed={selected === 5}
          className={`${baseClass} ${selected === 5 ? activeClass : idleClass}`}
          disabled={isPending}
          onClick={() => choose(5)}
          title="5'li görünüm"
          type="button"
        >
          <ColumnsIcon columns={5} />
        </button>
      </div>
    </div>
  );
}
