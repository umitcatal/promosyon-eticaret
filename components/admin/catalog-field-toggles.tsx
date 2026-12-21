"use client";

import type { ReactNode } from "react";
import { inputClass, labelClass } from "@/components/ui/styles";
import { CatalogCardDesigner } from "@/components/admin/catalog-card-designer";
import type {
  CatalogConfig,
  CatalogFields,
  StripConfig,
} from "@/lib/catalog-types";

function Section({
  children,
  description,
  title,
}: {
  children: ReactNode;
  description?: string;
  title: string;
}) {
  return (
    <div className="space-y-3">
      <div>
        <p className="text-sm font-bold text-zinc-800">{title}</p>
        {description ? (
          <p className="mt-0.5 text-xs leading-5 text-zinc-500">
            {description}
          </p>
        ) : null}
      </div>
      {children}
    </div>
  );
}

function Checkbox({
  checked,
  label,
  onChange,
}: {
  checked: boolean;
  label: string;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="flex items-center gap-2 text-sm font-medium text-zinc-700">
      <input
        checked={checked}
        className="size-4 accent-orange-600"
        onChange={(event) => onChange(event.target.checked)}
        type="checkbox"
      />
      {label}
    </label>
  );
}

function RadioGroup<T extends string | number>({
  onChange,
  options,
  value,
}: {
  onChange: (value: T) => void;
  options: { value: T; label: string }[];
  value: T;
}) {
  return (
    <div className="flex flex-wrap gap-4">
      {options.map((option) => (
        <label
          className="flex items-center gap-2 text-sm font-medium text-zinc-700"
          key={option.value}
        >
          <input
            checked={value === option.value}
            className="size-4 accent-orange-600"
            onChange={() => onChange(option.value)}
            type="radio"
          />
          {option.label}
        </label>
      ))}
    </div>
  );
}

function ColorInput({
  label,
  onChange,
  value,
}: {
  label: string;
  onChange: (value: string) => void;
  value: string;
}) {
  return (
    <label className="flex items-center gap-2 text-sm font-medium text-zinc-700">
      <input
        className="h-8 w-12 cursor-pointer rounded-sm border border-line-strong bg-paper p-1"
        onChange={(event) => onChange(event.target.value)}
        type="color"
        value={value}
      />
      {label}
      <span className="font-mono text-xs text-zinc-500">{value}</span>
    </label>
  );
}

function StripEditor({
  label,
  onChange,
  strip,
}: {
  label: string;
  onChange: (strip: StripConfig) => void;
  strip: StripConfig;
}) {
  const patch = (partial: Partial<StripConfig>) =>
    onChange({ ...strip, ...partial });
  return (
    <div className="rounded-sm border border-line bg-surface/60 p-3">
      <div className="flex flex-wrap items-center gap-4">
        <Checkbox
          checked={strip.enabled}
          label={`${label} şeridini göster`}
          onChange={(enabled) => patch({ enabled })}
        />
        {strip.enabled ? (
          <>
            <ColorInput
              label="Arka plan"
              onChange={(background) => patch({ background })}
              value={strip.background}
            />
            <ColorInput
              label="Yazı"
              onChange={(text) => patch({ text })}
              value={strip.text}
            />
          </>
        ) : null}
      </div>
      {strip.enabled ? (
        <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2">
          <Checkbox
            checked={strip.showLogo}
            label="Logo"
            onChange={(showLogo) => patch({ showLogo })}
          />
          <Checkbox
            checked={strip.showWebsite}
            label="Web sitesi"
            onChange={(showWebsite) => patch({ showWebsite })}
          />
          <Checkbox
            checked={strip.showEmail}
            label="E-posta"
            onChange={(showEmail) => patch({ showEmail })}
          />
          <Checkbox
            checked={strip.showPhone}
            label="Telefon"
            onChange={(showPhone) => patch({ showPhone })}
          />
          <Checkbox
            checked={strip.showPageNumbers}
            label="Sayfa X / Y"
            onChange={(showPageNumbers) => patch({ showPageNumbers })}
          />
        </div>
      ) : null}
    </div>
  );
}

const FIELD_OPTIONS: { key: keyof CatalogFields; label: string }[] = [
  { key: "image", label: "İlk görsel" },
  { key: "extraImages", label: "Ek görseller" },
  { key: "name", label: "Ürün adı" },
  { key: "sku", label: "Ürün kodu (SKU)" },
  { key: "description", label: "Açıklama / ölçü" },
  { key: "variantNames", label: "Varyant adları" },
  { key: "price", label: "Fiyat" },
  { key: "moq", label: "Min. sipariş adedi (MOQ)" },
  { key: "note", label: "Ürün notu (baskı/özel üretim)" },
];

export function CatalogFieldToggles({
  config,
  onChange,
}: {
  config: CatalogConfig;
  onChange: (config: CatalogConfig) => void;
}) {
  const patch = (partial: Partial<CatalogConfig>) =>
    onChange({ ...config, ...partial });
  const patchFields = (partial: Partial<CatalogFields>) =>
    patch({ fields: { ...config.fields, ...partial } });

  return (
    <div className="space-y-6">
      <Section
        description="Ürün kartlarında hangi bilgilerin görüneceğini seçin."
        title="Kart Alanları"
      >
        <div className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
          {FIELD_OPTIONS.map((field) => (
            <Checkbox
              checked={config.fields[field.key]}
              key={field.key}
              label={field.label}
              onChange={(checked) => patchFields({ [field.key]: checked })}
            />
          ))}
        </div>
        <CatalogCardDesigner config={config} onChange={onChange} />
      </Section>

      <Section
        description="Sayfa düzeni, varyant gösterimi ve kategori ayırıcıları."
        title="Düzen"
      >
        <div className="space-y-3">
          <div>
            <span className={labelClass}>Sütun sayısı</span>
            <RadioGroup
              onChange={(gridColumns) => patch({ gridColumns })}
              options={[
                { value: 3, label: "3 sütun" },
                { value: 4, label: "4 sütun" },
                { value: 5, label: "5 sütun" },
                { value: 6, label: "6 sütun" },
              ]}
              value={config.gridColumns}
            />
          </div>
          <div>
            <span className={labelClass}>Varyant gösterimi</span>
            <RadioGroup
              onChange={(variantMode) => patch({ variantMode })}
              options={[
                {
                  value: "summary",
                  label: "Tek kartta özet (varyant adları)",
                },
                {
                  value: "rows",
                  label: "Varyant bazlı satırlar",
                },
              ]}
              value={config.variantMode}
            />
          </div>
          <div>
            <span className={labelClass}>Kategori ayırıcıları</span>
            <RadioGroup
              onChange={(separators) => patch({ separators })}
              options={[
                { value: "none", label: "Yok (tek akış)" },
                {
                  value: "inline",
                  label: "Başlık kutusu (aynı sayfa)",
                },
                {
                  value: "page",
                  label: "Her kategori yeni sayfadan başlasın",
                },
              ]}
              value={config.separators}
            />
            {config.separators !== "none" ? (
              <div className="mt-3 space-y-2">
                <p className="text-xs leading-5 text-zinc-500">
                  Kategori başlığı görsel olmadan, arka planlı bir kutu içinde
                  yazı olarak basılır.
                </p>
                <div className="flex flex-wrap items-center gap-4">
                  <ColorInput
                    label="Başlık arka planı"
                    onChange={(background) =>
                      patch({
                        categoryHeader: {
                          ...config.categoryHeader,
                          background,
                        },
                      })
                    }
                    value={config.categoryHeader.background}
                  />
                  <ColorInput
                    label="Başlık yazı rengi"
                    onChange={(text) =>
                      patch({
                        categoryHeader: { ...config.categoryHeader, text },
                      })
                    }
                    value={config.categoryHeader.text}
                  />
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </Section>

      <Section description="Fiyat gösterimi ve KDV etiketi." title="Fiyat">
        <div className="space-y-3">
          <RadioGroup
            onChange={(display) => patch({ price: { ...config.price, display } })}
            options={[
              { value: "show", label: "Fiyatı göster" },
              { value: "hide", label: "Gizle" },
              { value: "ask", label: '"Fiyat Sorunuz" yaz' },
            ]}
            value={config.price.display}
          />
          {config.price.display === "show" ? (
            <RadioGroup
              onChange={(vatLabel) => patch({ price: { ...config.price, vatLabel } })}
              options={[
                { value: "include", label: "KDV Dahil" },
                { value: "exclude", label: "KDV Hariç" },
              ]}
              value={config.price.vatLabel}
            />
          ) : null}
        </div>
      </Section>

      <Section
        description="Kataloğun ilk sayfası; logo ve şirket bilgileri otomatik gelir."
        title="Kapak"
      >
        <div className="space-y-3">
          <Checkbox
            checked={config.cover.enabled}
            label="Kapak sayfası ekle"
            onChange={(enabled) =>
              patch({ cover: { ...config.cover, enabled } })
            }
          />
          {config.cover.enabled ? (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className={labelClass} htmlFor="catalog-cover-title">
                    Katalog başlığı
                  </label>
                  <input
                    className={inputClass}
                    id="catalog-cover-title"
                    onChange={(event) =>
                      patch({
                        cover: { ...config.cover, title: event.target.value },
                      })
                    }
                    placeholder="Örn: 2026 Promosyon Ürünleri Kataloğu"
                    value={config.cover.title}
                  />
                </div>
                <div>
                  <label className={labelClass} htmlFor="catalog-cover-customer">
                    Müşteri adı (opsiyonel)
                  </label>
                  <input
                    className={inputClass}
                    id="catalog-cover-customer"
                    onChange={(event) =>
                      patch({
                        cover: { ...config.cover, customer: event.target.value },
                      })
                    }
                    placeholder="Örn: Örnek Şirket A.Ş."
                    value={config.cover.customer}
                  />
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-4">
                <Checkbox
                  checked={config.cover.showDate}
                  label="Tarihi göster (GG.AA.YYYY)"
                  onChange={(showDate) =>
                    patch({ cover: { ...config.cover, showDate } })
                  }
                />
                <ColorInput
                  label="Tema rengi"
                  onChange={(background) =>
                    patch({ cover: { ...config.cover, background } })
                  }
                  value={config.cover.background}
                />
                <ColorInput
                  label="Yazı rengi"
                  onChange={(textColor) =>
                    patch({ cover: { ...config.cover, textColor } })
                  }
                  value={config.cover.textColor}
                />
              </div>
              <Checkbox
                checked={config.cover.textShadow}
                label="Kapak metinlerine gölge ekle"
                onChange={(textShadow) =>
                  patch({ cover: { ...config.cover, textShadow } })
                }
              />
            </>
          ) : null}
        </div>
      </Section>

      <Section
        description="Kategori listesi ve otomatik hesaplanan sayfa numaraları."
        title="İçindekiler (TOC)"
      >
        <div className="space-y-3">
          <Checkbox
            checked={config.toc.enabled}
            label="İçindekiler sayfası ekle"
            onChange={(enabled) => patch({ toc: { ...config.toc, enabled } })}
          />
          {config.toc.enabled ? (
            <div className="max-w-xs">
              <label className={labelClass} htmlFor="catalog-toc-title">
                Başlık
              </label>
              <input
                className={inputClass}
                id="catalog-toc-title"
                onChange={(event) =>
                  patch({ toc: { ...config.toc, title: event.target.value } })
                }
                value={config.toc.title}
              />
            </div>
          ) : null}
        </div>
      </Section>

      <Section
        description="Kapak hariç tüm sayfalarda tekrarlanan üst ve alt şeritler."
        title="Üst / Alt Şeritler"
      >
        <div className="space-y-3">
          <StripEditor
            label="Üst (header)"
            onChange={(header) => patch({ header })}
            strip={config.header}
          />
          <StripEditor
            label="Alt (footer)"
            onChange={(footer) => patch({ footer })}
            strip={config.footer}
          />
          <Checkbox
            checked={config.showStripsOnCover}
            label="Şeritleri kapak sayfasında da göster"
            onChange={(showStripsOnCover) => patch({ showStripsOnCover })}
          />
        </div>
      </Section>
    </div>
  );
}
