"use client";

import { useMemo, useState } from "react";
import Select, {
  components,
  type ClassNamesConfig,
  type DropdownIndicatorProps,
  type OptionProps,
} from "react-select";
import { Check, ChevronDown, GripVertical, Plus, X } from "lucide-react";
import { labelClass, inputClass } from "@/components/ui/styles";
import { foldTr } from "@/lib/search-fold";
import type { CatalogProductOption } from "@/lib/catalog-products";
import type { CatalogScope } from "@/lib/catalog-types";
import type { CategoryOption } from "@/lib/types";

function thumbSrc(src: string | null): string | null {
  if (!src) return null;
  return /^https?:\/\//i.test(src)
    ? `/api/catalog-images?url=${encodeURIComponent(src)}`
    : src;
}

type CategoryChoice = { value: string; label: string };

const selectClassNames: ClassNamesConfig<CategoryChoice, true> = {
  container: () => "relative w-full text-sm",
  control: (state) =>
    [
      "flex w-full items-center rounded-sm border bg-paper px-3 py-2 text-ink transition",
      state.isFocused || state.menuIsOpen
        ? "border-brand-500 ring-2 ring-brand-500/20"
        : "border-line-strong hover:border-ink/30",
    ].join(" "),
  valueContainer: () => "flex flex-1 flex-wrap items-center gap-1 p-0",
  input: () => "m-0 min-w-12 border-0 bg-transparent p-0 text-sm text-ink outline-none",
  placeholder: () => "truncate text-ink-muted/60",
  multiValue: () =>
    "flex items-center gap-1 rounded-sm bg-brand-50 px-1.5 py-0.5 text-xs font-medium text-brand-800",
  multiValueLabel: () => "max-w-40 truncate",
  multiValueRemove: () =>
    "cursor-pointer rounded-sm p-0.5 text-ink-muted transition hover:bg-brand-100 hover:text-brand-900",
  indicatorsContainer: () => "flex shrink-0 items-center gap-0.5 pl-2",
  clearIndicator: () =>
    "cursor-pointer rounded-sm p-0.5 text-ink-muted transition hover:bg-surface hover:text-ink",
  dropdownIndicator: () => "cursor-pointer p-0.5 text-ink-muted",
  indicatorSeparator: () => "hidden",
  menu: () =>
    "overflow-hidden rounded-sm border border-line bg-sheet shadow-[0_12px_32px_-12px_rgba(20,19,15,0.35)]",
  menuList: () => "search-scroll max-h-72 overflow-y-auto py-1",
  option: (state) =>
    [
      "cursor-pointer px-3 py-2 text-sm transition-colors",
      state.isSelected
        ? "bg-brand-600 text-white"
        : state.isFocused
          ? "bg-brand-50 text-brand-800"
          : "text-ink",
    ].join(" "),
  noOptionsMessage: () => "px-3 py-6 text-center text-sm text-ink-muted",
};

function CategoryOptionRow(props: OptionProps<CategoryChoice, true>) {
  const { data, isSelected } = props;
  return (
    <components.Option {...props}>
      <span className="flex items-center gap-2">
        <span className="flex h-4 w-4 shrink-0 items-center justify-center">
          {isSelected ? <Check size={14} strokeWidth={3} /> : null}
        </span>
        <span className="min-w-0 flex-1 break-words">{data.label}</span>
      </span>
    </components.Option>
  );
}

function DropdownIndicator(props: DropdownIndicatorProps<CategoryChoice, true>) {
  return (
    <components.DropdownIndicator {...props}>
      <ChevronDown size={16} />
    </components.DropdownIndicator>
  );
}

function CategoryMultiSelect({
  categories,
  selectedIds,
  onChange,
}: {
  categories: CategoryOption[];
  selectedIds: number[];
  onChange: (ids: number[]) => void;
}) {
  const choices = useMemo<CategoryChoice[]>(
    () =>
      categories.map((category) => ({
        value: String(category.id),
        label: category.name,
      })),
    [categories]
  );
  const [menuIsOpen, setMenuIsOpen] = useState(false);
  const [portalTarget] = useState<HTMLElement | null>(() =>
    typeof document === "undefined" ? null : document.body
  );
  const value = choices.filter((choice) =>
    selectedIds.includes(Number(choice.value))
  );

  return (
    <Select<CategoryChoice, true>
      classNames={selectClassNames}
      components={{
        Option: CategoryOptionRow,
        DropdownIndicator,
      }}
      hideSelectedOptions={false}
      inputId="catalog-category-select"
      instanceId="catalog-category-select"
      isClearable
      isMulti
      isSearchable
      menuIsOpen={menuIsOpen}
      onMenuOpen={() => setMenuIsOpen(true)}
      onMenuClose={() => setMenuIsOpen(false)}
      menuPlacement="auto"
      menuPosition="fixed"
      menuPortalTarget={portalTarget}
      menuShouldScrollIntoView={false}
      noOptionsMessage={() => "Kategori bulunamadı"}
      onChange={(next) =>
        onChange(next.map((choice) => Number(choice.value)))
      }
      options={choices}
      placeholder="Kategori seçin"
      styles={{ menuPortal: (base) => ({ ...base, zIndex: 60 }) }}
      unstyled
      value={value}
    />
  );
}

function ManualPicker({
  productOptions,
  productIds,
  onChange,
}: {
  productOptions: CatalogProductOption[];
  productIds: number[];
  onChange: (ids: number[]) => void;
}) {
  const [query, setQuery] = useState("");
  const [dragId, setDragId] = useState<number | null>(null);
  const [dragOverId, setDragOverId] = useState<number | null>(null);

  const byId = useMemo(
    () => new Map(productOptions.map((option) => [option.id, option])),
    [productOptions]
  );

  const selected = productIds
    .map((id) => byId.get(id))
    .filter((option): option is CatalogProductOption => Boolean(option));

  const foldedQuery = foldTr(query.trim());
  const results = useMemo(() => {
    if (!foldedQuery) return [];
    return productOptions
      .filter(
        (option) =>
          !productIds.includes(option.id) &&
          foldTr(`${option.code} ${option.name}`).includes(foldedQuery)
      )
      .slice(0, 40);
  }, [productOptions, productIds, foldedQuery]);

  function add(id: number) {
    if (productIds.includes(id)) return;
    onChange([...productIds, id]);
  }

  function remove(id: number) {
    onChange(productIds.filter((item) => item !== id));
  }

  function dropOn(targetId: number) {
    setDragOverId(null);
    if (dragId === null || dragId === targetId) return;
    const next = [...productIds];
    const from = next.indexOf(dragId);
    const to = next.indexOf(targetId);
    if (from < 0 || to < 0) return;
    next.splice(from, 1);
    next.splice(to, 0, dragId);
    setDragId(null);
    onChange(next);
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="space-y-2">
        <span className={labelClass}>Ürün ara ve ekle</span>
        <input
          className={inputClass}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Kod veya ad yazın..."
          type="search"
          value={query}
        />
        {foldedQuery ? (
          <ul className="search-scroll max-h-80 space-y-1 overflow-y-auto rounded-sm border border-line bg-sheet p-2">
            {results.length === 0 ? (
              <li className="px-2 py-4 text-center text-sm text-ink-muted">
                Eşleşen ürün bulunamadı
              </li>
            ) : (
              results.map((option) => (
                <li
                  className="flex items-center gap-2 rounded-sm px-2 py-1.5 transition hover:bg-surface"
                  key={option.id}
                >
                  {thumbSrc(option.image) ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      alt=""
                      className="h-9 w-9 shrink-0 rounded-sm border border-line bg-paper object-cover"
                      src={thumbSrc(option.image) ?? ""}
                    />
                  ) : (
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-sm border border-line bg-surface text-xs font-bold text-ink-muted">
                      ?
                    </span>
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">
                      {option.name}
                    </span>
                    <span className="block truncate font-mono text-xs text-ink-muted">
                      {option.code}
                    </span>
                  </span>
                  <button
                    aria-label="Ekle"
                    className="cursor-pointer rounded-sm border border-line-strong p-1 text-ink-muted transition hover:border-brand-500 hover:text-brand-600"
                    onClick={() => add(option.id)}
                    type="button"
                  >
                    <Plus size={14} />
                  </button>
                </li>
              ))
            )}
          </ul>
        ) : (
          <p className="text-xs leading-5 text-zinc-500">
            Aramak için en az 2 harf girin. Eklenen ürünler sağdaki listede
            sıralanır; katalog sırası bu listedeki sıradır.
          </p>
        )}
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className={labelClass}>Seçilen ürünler</span>
          <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-xs font-semibold text-zinc-600">
            {selected.length} ürün
          </span>
        </div>
        {selected.length === 0 ? (
          <p className="rounded-sm border border-dashed border-line-strong px-3 py-8 text-center text-sm text-ink-muted">
            Henüz ürün seçilmedi
          </p>
        ) : (
          <ul className="search-scroll max-h-96 space-y-1 overflow-y-auto rounded-sm border border-line bg-sheet p-2">
            {selected.map((option, index) => (
              <li
                className={`flex items-center gap-1 rounded-sm border bg-paper px-1.5 py-1 transition ${
                  dragOverId === option.id && dragId !== option.id
                    ? "border-brand-500"
                    : "border-transparent"
                }`}
                draggable
                key={option.id}
                onDragEnd={() => {
                  setDragId(null);
                  setDragOverId(null);
                }}
                onDragOver={(event) => {
                  event.preventDefault();
                  if (dragId !== option.id) setDragOverId(option.id);
                }}
                onDragStart={() => setDragId(option.id)}
                onDrop={(event) => {
                  event.preventDefault();
                  dropOn(option.id);
                }}
              >
                <span
                  className="cursor-grab p-1 text-ink-muted active:cursor-grabbing"
                  title="Sürükleyerek sıralayın"
                >
                  <GripVertical size={14} />
                </span>
                <span className="w-6 text-center font-mono text-xs text-ink-muted">
                  {index + 1}
                </span>
                <span className="min-w-0 flex-1 truncate text-sm">
                  {option.name}
                </span>
                <span
                  className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${
                    option.stock === null
                      ? "bg-zinc-100 text-zinc-500"
                      : option.stock > 0
                        ? "bg-emerald-50 text-emerald-700"
                        : "bg-red-50 text-red-700"
                  }`}
                >
                  {option.stock === null
                    ? "Stok: -"
                    : option.stock > 0
                      ? `Stok: ${option.stock}`
                      : "Tükendi"}
                </span>
                <button
                  aria-label="Kaldır"
                  className="cursor-pointer rounded-sm p-1 text-ink-muted transition hover:bg-red-50 hover:text-red-600"
                  onClick={() => remove(option.id)}
                  type="button"
                >
                  <X size={14} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

export function CatalogScopePicker({
  categories,
  onChange,
  productOptions,
  scope,
}: {
  categories: CategoryOption[];
  onChange: (scope: CatalogScope) => void;
  productOptions: CatalogProductOption[];
  scope: CatalogScope;
}) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-5">
        {(
          [
            { mode: "all", label: "Tüm ürünler" },
            { mode: "categories", label: "Kategori bazlı seçim" },
            { mode: "manual", label: "Manuel ürün seçimi" },
          ] as const
        ).map((option) => (
          <label
            className="flex items-center gap-2 text-sm font-medium text-zinc-700"
            key={option.mode}
          >
            <input
              checked={scope.mode === option.mode}
              className="size-4 accent-orange-600"
              name="catalog-scope"
              onChange={() =>
                onChange(
                  option.mode === "categories"
                    ? { mode: "categories", categoryIds: [] }
                    : option.mode === "manual"
                      ? { mode: "manual", productIds: [] }
                      : { mode: "all" }
                )
              }
              type="radio"
            />
            {option.label}
          </label>
        ))}
      </div>

      {scope.mode === "categories" ? (
        <CategoryMultiSelect
          categories={categories}
          onChange={(categoryIds) =>
            onChange({ mode: "categories", categoryIds })
          }
          selectedIds={scope.categoryIds}
        />
      ) : null}

      {scope.mode === "manual" ? (
        <ManualPicker
          onChange={(productIds) => onChange({ mode: "manual", productIds })}
          productIds={scope.productIds}
          productOptions={productOptions}
        />
      ) : null}
    </div>
  );
}
