"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import {
  ChevronDown,
  ChevronRight,
  ChevronUp,
  GripVertical,
  Image as ImageIcon,
  Palette,
  X,
} from "lucide-react";
import { formatCatalogPriceLabel } from "@/lib/catalog-pdf";
import {
  CATALOG_CARD_ELEMENT_FIELDS,
  CATALOG_CARD_ELEMENT_LABELS,
  isCardElementEnabled,
  type CatalogCardConfig,
  type CatalogCardElementKey,
  type CatalogCardElementStyle,
  type CatalogConfig,
} from "@/lib/catalog-types";

function clampStep(
  value: number,
  min: number,
  max: number,
  step: number
): number {
  const clamped = Math.min(max, Math.max(min, value));
  return Number((Math.round(clamped / step) * step).toFixed(2));
}

function NumberInput({
  compact = false,
  label,
  max,
  min,
  onChange,
  step = 0.5,
  suffix,
  value,
}: {
  compact?: boolean;
  label: string;
  max: number;
  min: number;
  onChange: (value: number) => void;
  step?: number;
  suffix?: string;
  value: number;
}) {
  const [text, setText] = useState(String(value));

  useEffect(() => {
    setText(String(value));
  }, [value]);

  function handleChange(raw: string) {
    setText(raw);
    if (raw.trim() === "") return;
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) return;
    const snapped = Number((Math.round(parsed / step) * step).toFixed(2));
    if (snapped !== value) onChange(snapped);
  }

  function handleBlur() {
    const parsed = Number(text);
    if (text.trim() === "" || !Number.isFinite(parsed)) {
      setText(String(value));
      return;
    }
    const next = clampStep(parsed, min, max, step);
    setText(String(next));
    if (next !== value) onChange(next);
  }

  const input = (
    <input
      className={
        compact
          ? "w-14 rounded-sm border border-line-strong bg-paper px-1.5 py-1 text-right text-xs tabular-nums text-ink outline-none focus:border-orange-500"
          : "w-full rounded-sm border border-line-strong bg-paper px-2 py-1.5 text-sm tabular-nums text-ink outline-none focus:border-orange-500"
      }
      max={max}
      min={min}
      onBlur={handleBlur}
      onChange={(event) => handleChange(event.target.value)}
      step={step}
      type="number"
      value={text}
    />
  );

  if (compact) {
    return (
      <label className="flex items-center gap-1 text-[11px] font-semibold text-zinc-500">
        {label}
        {input}
      </label>
    );
  }

  return (
    <label className="block">
      <span className="mb-1 block text-[11px] font-semibold text-zinc-500">
        {label}
      </span>
      <span className="flex items-center gap-1.5">
        {input}
        {suffix ? (
          <span className="shrink-0 text-[11px] text-zinc-400">{suffix}</span>
        ) : null}
      </span>
    </label>
  );
}

function ColorField({
  label,
  onChange,
  value,
}: {
  label: string;
  onChange: (value: string) => void;
  value: string;
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-[11px] font-semibold text-zinc-500">
        {label}
      </span>
      <span className="flex items-center gap-2">
        <input
          className="h-8 w-10 shrink-0 cursor-pointer rounded-sm border border-line-strong bg-paper p-1"
          onChange={(event) => onChange(event.target.value)}
          type="color"
          value={value}
        />
        <span className="font-mono text-xs text-zinc-500">{value}</span>
      </span>
    </label>
  );
}

const SAMPLE_VARIANTS = [
  { name: "Kırmızı", price: 120 },
  { name: "Mavi", price: 130 },
  { name: "Siyah", price: 135 },
];

function SampleCard({ config }: { config: CatalogConfig }) {
  const { card, fields } = config;
  const px = (pt: number) => Math.max(1, pt * 1.15);
  const priceLabel = (value: number) =>
    config.price.display === "ask"
      ? "Fiyat Sorunuz"
      : formatCatalogPriceLabel(value, config.price.vatLabel, 20);

  function renderElement(key: CatalogCardElementKey) {
    const element = card.elements[key];
    switch (key) {
      case "image":
        return (
          <div
            className="rounded-sm"
            key={key}
            style={{
              border:
                card.imageBorderWidth > 0
                  ? `${Math.max(1, Math.round(card.imageBorderWidth))}px solid ${card.imageBorderColor}`
                  : undefined,
              marginBottom: px(element.spacing),
              padding: px(card.imagePadding),
            }}
          >
            <div className="flex aspect-square w-full flex-col items-center justify-center gap-1 bg-gradient-to-br from-zinc-100 to-zinc-200 text-zinc-400">
              <ImageIcon size={22} />
              <span className="text-[9px] font-semibold uppercase tracking-wide">
                Ürün görseli
              </span>
            </div>
            {fields.extraImages ? (
              <div className="mt-1 grid grid-cols-3 gap-1">
                {[0, 1, 2].map((index) => (
                  <div
                    className="flex aspect-square items-center justify-center rounded-[2px] bg-zinc-100 text-zinc-400"
                    key={index}
                  >
                    <ImageIcon size={10} />
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        );
      case "name":
        return (
          <p
            className="font-bold leading-snug text-zinc-900"
            key={key}
            style={{
              fontSize: px(element.fontSize),
              marginBottom: px(element.spacing),
            }}
          >
            Örnek Promosyon Ürünü
          </p>
        );
      case "sku":
        return (
          <p
            className="font-mono text-zinc-500"
            key={key}
            style={{
              fontSize: px(element.fontSize),
              marginBottom: px(element.spacing),
            }}
          >
            PRM-001
          </p>
        );
      case "description":
        return (
          <p
            className="leading-snug text-zinc-600"
            key={key}
            style={{
              fontSize: px(element.fontSize),
              marginBottom: px(element.spacing),
            }}
          >
            Örnek ürün açıklaması ve ölçü bilgisi burada görünür.
          </p>
        );
      case "variants":
        if (config.variantMode === "summary") {
          return (
            <p
              className="truncate text-zinc-500"
              key={key}
              style={{
                fontSize: px(element.fontSize),
                marginBottom: px(element.spacing),
              }}
            >
              Kırmızı · Mavi · Siyah
            </p>
          );
        }
        return (
          <ul
            className="space-y-0.5 text-zinc-600"
            key={key}
            style={{
              fontSize: px(element.fontSize),
              marginBottom: px(element.spacing),
            }}
          >
            {SAMPLE_VARIANTS.map((variant) => (
              <li
                className="flex items-baseline justify-between gap-2"
                key={variant.name}
              >
                <span>{variant.name}</span>
                {config.price.display === "show" ? (
                  <span className="font-semibold">
                    {priceLabel(variant.price)}
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        );
      case "price":
        if (config.price.display === "hide") return null;
        return (
          <p
            className="font-bold text-zinc-900"
            key={key}
            style={{
              color:
                config.price.display === "ask"
                  ? config.cover.background
                  : undefined,
              fontSize: px(element.fontSize),
              marginBottom: px(element.spacing),
            }}
          >
            {priceLabel(120)}
          </p>
        );
      case "moq":
        return (
          <p
            className="font-semibold"
            key={key}
            style={{
              color: config.cover.background,
              fontSize: px(element.fontSize),
              marginBottom: px(element.spacing),
            }}
          >
            Minimum sipariş: 50 adet
          </p>
        );
      case "note":
        return (
          <p
            className="italic leading-snug text-amber-700"
            key={key}
            style={{
              fontSize: px(element.fontSize),
              marginBottom: px(element.spacing),
            }}
          >
            Baskı ve özel üretim seçenekleri mevcuttur.
          </p>
        );
      default:
        return null;
    }
  }

  return (
    <div
      className="mx-auto w-full max-w-[230px] rounded-sm bg-white"
      style={{
        border:
          card.borderWidth > 0
            ? `${Math.max(1, Math.round(card.borderWidth))}px solid ${card.borderColor}`
            : "1px dashed #d4d4d8",
        padding: px(card.padding),
      }}
    >
      {card.order.map((key) =>
        isCardElementEnabled(fields, key) ? renderElement(key) : null
      )}
    </div>
  );
}

export function CatalogCardDesigner({
  config,
  onChange,
}: {
  config: CatalogConfig;
  onChange: (config: CatalogConfig) => void;
}) {
  const [open, setOpen] = useState(false);
  const [portalTarget] = useState<HTMLElement | null>(() =>
    typeof document === "undefined" ? null : document.body
  );
  const [dragId, setDragId] = useState<CatalogCardElementKey | null>(null);
  const [dragOverId, setDragOverId] = useState<CatalogCardElementKey | null>(
    null
  );

  useEffect(() => {
    if (!open) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  const card = config.card;

  const patchCard = (partial: Partial<CatalogCardConfig>) =>
    onChange({ ...config, card: { ...card, ...partial } });

  const patchElement = (
    key: CatalogCardElementKey,
    partial: Partial<CatalogCardElementStyle>
  ) =>
    patchCard({
      elements: {
        ...card.elements,
        [key]: { ...card.elements[key], ...partial },
      },
    });

  function move(from: number, to: number) {
    if (to < 0 || to >= card.order.length || from === to) return;
    const next = [...card.order];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    patchCard({ order: next });
  }

  function dropOn(target: CatalogCardElementKey) {
    setDragOverId(null);
    if (dragId === null || dragId === target) return;
    const next = [...card.order];
    const from = next.indexOf(dragId);
    const to = next.indexOf(target);
    if (from < 0 || to < 0) return;
    next.splice(from, 1);
    next.splice(to, 0, dragId);
    setDragId(null);
    patchCard({ order: next });
  }

  return (
    <>
      <button
        className="group flex w-full items-center gap-3 rounded-xl border border-dashed border-orange-300 bg-orange-50/60 px-4 py-3 text-left transition hover:border-orange-500 hover:bg-orange-50"
        onClick={() => setOpen(true)}
        type="button"
      >
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-orange-600 text-white">
          <Palette size={18} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-bold text-zinc-900">
            Ürün kartı tasarla
          </span>
          <span className="block text-xs leading-5 text-zinc-600">
            Öğe sırası, yazı boyutu, boşluklar, görsel çerçevesi ve canlı kart
            önizlemesi
          </span>
        </span>
        <ChevronRight className="size-4 shrink-0 text-orange-600 transition group-hover:translate-x-0.5" />
      </button>

      {open && portalTarget
        ? createPortal(
            <div
              className="fixed inset-0 z-[90] flex items-center justify-center bg-zinc-900/50 p-4"
              onMouseDown={(event) => {
                if (event.target === event.currentTarget) setOpen(false);
              }}
            >
              <div
                aria-label="Ürün kartı tasarla"
                aria-modal="true"
                className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
                role="dialog"
              >
                <div className="flex items-start justify-between gap-4 border-b border-zinc-200 px-5 py-3.5">
                  <div>
                    <p className="text-base font-bold text-zinc-900">
                      Ürün kartı tasarla
                    </p>
                    <p className="mt-0.5 text-xs leading-5 text-zinc-500">
                      Değişiklikler canlı önizlemeye ve PDF&apos;e anında
                      yansır. Ölçüler punto (pt) cinsindendir.
                    </p>
                  </div>
                  <button
                    aria-label="Kapat"
                    className="rounded-sm border border-line-strong p-1.5 text-ink-muted transition hover:border-ink/40 hover:text-ink"
                    onClick={() => setOpen(false)}
                    type="button"
                  >
                    <X size={16} />
                  </button>
                </div>

                <div className="grid flex-1 gap-5 overflow-y-auto p-5 lg:grid-cols-[minmax(0,1fr)_270px]">
                  <div className="space-y-5">
                    <section>
                      <p className="text-sm font-bold text-zinc-800">
                        Kart çerçevesi
                      </p>
                      <div className="mt-2 grid gap-3 sm:grid-cols-3">
                        <NumberInput
                          label="İç boşluk"
                          max={24}
                          min={0}
                          onChange={(padding) => patchCard({ padding })}
                          step={1}
                          suffix="pt"
                          value={card.padding}
                        />
                        <NumberInput
                          label="Çerçeve kalınlığı"
                          max={4}
                          min={0}
                          onChange={(borderWidth) =>
                            patchCard({ borderWidth })
                          }
                          suffix="pt"
                          value={card.borderWidth}
                        />
                        <ColorField
                          label="Çerçeve rengi"
                          onChange={(borderColor) =>
                            patchCard({ borderColor })
                          }
                          value={card.borderColor}
                        />
                      </div>
                    </section>

                    <section>
                      <p className="text-sm font-bold text-zinc-800">
                        Görsel çerçevesi
                      </p>
                      <div className="mt-2 grid gap-3 sm:grid-cols-3">
                        <NumberInput
                          label="Görsel iç boşluğu"
                          max={20}
                          min={0}
                          onChange={(imagePadding) =>
                            patchCard({ imagePadding })
                          }
                          step={1}
                          suffix="pt"
                          value={card.imagePadding}
                        />
                        <NumberInput
                          label="Kenarlık kalınlığı"
                          max={4}
                          min={0}
                          onChange={(imageBorderWidth) =>
                            patchCard({ imageBorderWidth })
                          }
                          suffix="pt"
                          value={card.imageBorderWidth}
                        />
                        <ColorField
                          label="Kenarlık rengi"
                          onChange={(imageBorderColor) =>
                            patchCard({ imageBorderColor })
                          }
                          value={card.imageBorderColor}
                        />
                      </div>
                    </section>

                    <section>
                      <p className="text-sm font-bold text-zinc-800">
                        Kart öğeleri
                      </p>
                      <p className="mt-0.5 text-xs leading-5 text-zinc-500">
                        Sıralamak için tutup sürükleyin veya okları kullanın.
                        Görünen öğeleri işaretleyin; her öğe için punto ve alt
                        boşluk ayarlayın.
                      </p>
                      <ul className="mt-2 space-y-1.5">
                        {card.order.map((key, index) => {
                          const field = CATALOG_CARD_ELEMENT_FIELDS[key];
                          const element = card.elements[key];
                          const enabled = config.fields[field];
                          return (
                            <li
                              className={`flex flex-wrap items-center gap-2 rounded-sm border bg-white px-2 py-1.5 transition ${
                                dragOverId === key && dragId !== key
                                  ? "border-orange-500"
                                  : "border-zinc-200"
                              } ${enabled ? "" : "opacity-60"}`}
                              key={key}
                              onDragOver={(event) => {
                                event.preventDefault();
                                if (dragId !== key) setDragOverId(key);
                              }}
                              onDrop={(event) => {
                                event.preventDefault();
                                dropOn(key);
                              }}
                            >
                              <span
                                className="cursor-grab p-0.5 text-zinc-400 active:cursor-grabbing"
                                draggable
                                onDragEnd={() => {
                                  setDragId(null);
                                  setDragOverId(null);
                                }}
                                onDragStart={(event) => {
                                  event.dataTransfer.effectAllowed = "move";
                                  event.dataTransfer.setData("text/plain", key);
                                  setDragId(key);
                                }}
                                title="Sürükleyerek sıralayın"
                              >
                                <GripVertical size={15} />
                              </span>
                              <span className="w-4 text-center font-mono text-[11px] text-zinc-400">
                                {index + 1}
                              </span>
                              <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-sm font-medium text-zinc-700">
                                <input
                                  checked={enabled}
                                  className="size-4 accent-orange-600"
                                  onChange={(event) =>
                                    onChange({
                                      ...config,
                                      fields: {
                                        ...config.fields,
                                        [field]: event.target.checked,
                                      },
                                    })
                                  }
                                  type="checkbox"
                                />
                                <span className="truncate">
                                  {CATALOG_CARD_ELEMENT_LABELS[key]}
                                </span>
                              </label>
                              {key !== "image" ? (
                                <NumberInput
                                  compact
                                  label="Punto"
                                  max={24}
                                  min={5}
                                  onChange={(fontSize) =>
                                    patchElement(key, { fontSize })
                                  }
                                  value={element.fontSize}
                                />
                              ) : null}
                              <NumberInput
                                compact
                                label="Boşluk"
                                max={24}
                                min={0}
                                onChange={(spacing) =>
                                  patchElement(key, { spacing })
                                }
                                value={element.spacing}
                              />
                              <div className="flex flex-col">
                                <button
                                  aria-label="Yukarı taşı"
                                  className="cursor-pointer rounded-sm p-0.5 text-ink-muted transition hover:bg-surface hover:text-ink disabled:cursor-not-allowed disabled:opacity-30"
                                  disabled={index === 0}
                                  onClick={() => move(index, index - 1)}
                                  type="button"
                                >
                                  <ChevronUp size={13} />
                                </button>
                                <button
                                  aria-label="Aşağı taşı"
                                  className="cursor-pointer rounded-sm p-0.5 text-ink-muted transition hover:bg-surface hover:text-ink disabled:cursor-not-allowed disabled:opacity-30"
                                  disabled={index === card.order.length - 1}
                                  onClick={() => move(index, index + 1)}
                                  type="button"
                                >
                                  <ChevronDown size={13} />
                                </button>
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    </section>
                  </div>

                  <aside className="self-start lg:sticky lg:top-0">
                    <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-zinc-500">
                      Canlı kart önizleme
                    </p>
                    <div className="rounded-xl border border-zinc-200 bg-zinc-100 p-4">
                      <SampleCard config={config} />
                    </div>
                    <p className="mt-2 text-[11px] leading-4 text-zinc-500">
                      Örnek ürün verileriyle temsili görünüm; gerçek katalogda
                      ürün bilgileri ve görseller kullanılır.
                    </p>
                  </aside>
                </div>

                <div className="flex items-center justify-between gap-3 border-t border-zinc-200 px-5 py-3">
                  <p className="text-xs text-zinc-500">
                    Ayarlar &quot;Taslağı Kaydet&quot; veya &quot;PDF
                    Oluştur&quot; ile kalıcı olur.
                  </p>
                  <button
                    className="rounded-sm bg-orange-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-orange-700"
                    onClick={() => setOpen(false)}
                    type="button"
                  >
                    Tamam
                  </button>
                </div>
              </div>
            </div>,
            portalTarget
          )
        : null}
    </>
  );
}
