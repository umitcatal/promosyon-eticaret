"use client";

import { useActionState, useState } from "react";
import {
  deleteMinQuantityRuleAction,
  saveMinQuantityRuleAction,
  type MinQuantityActionState,
} from "@/app/actions/min-quantities";
import { CategorySelect } from "@/components/admin/category-select";
import { ProductSelect } from "@/components/admin/product-select";
import {
  errorTextClass,
  inputClass,
  labelClass,
  primaryButtonClass,
} from "@/components/ui/styles";
import { formatPrice } from "@/lib/format";
import type { AdminMinQuantityRule } from "@/lib/min-quantities";
import type { CategoryOption, ProductOption } from "@/lib/types";

const SCOPES = [
  { value: "product", label: "Ürün" },
  { value: "category", label: "Kategori" },
  { value: "price", label: "Fiyat Aralığı" },
] as const;

type ScopeType = (typeof SCOPES)[number]["value"];

function MinQuantityRuleForm({
  categories,
  editingRule,
  onEditDone,
  onScopeTypeChange,
  products,
  scopeType,
}: {
  categories: CategoryOption[];
  editingRule: AdminMinQuantityRule | null;
  onEditDone: () => void;
  onScopeTypeChange: (scope: ScopeType) => void;
  products: ProductOption[];
  scopeType: ScopeType;
}) {
  const [state, formAction, pending] = useActionState(
    saveMinQuantityRuleAction,
    {} as MinQuantityActionState
  );

  return (
    <form
      action={formAction}
      className="space-y-4 rounded-2xl border border-zinc-200 bg-white p-5"
      key={state.nonce ?? `min-qty-${editingRule?.id ?? "new"}`}
    >
      {editingRule ? (
        <input name="ruleId" type="hidden" value={editingRule.id} />
      ) : null}

      <div>
        <span className={labelClass}>Kural Tipi</span>
        <div className="mt-1 flex flex-wrap gap-4">
          {SCOPES.map((scope) => (
            <label
              className="flex items-center gap-2 text-sm font-medium text-zinc-700"
              key={scope.value}
            >
              <input
                checked={scopeType === scope.value}
                className="size-4 accent-orange-600"
                name="scopeType"
                onChange={() => onScopeTypeChange(scope.value)}
                type="radio"
                value={scope.value}
              />
              {scope.label}
            </label>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-end gap-4">
        {scopeType === "product" ? (
          <div className="min-w-72 flex-1">
            <ProductSelect
              defaultValue={editingRule?.product_id ?? null}
              products={products}
            />
          </div>
        ) : null}
        {scopeType === "category" ? (
          <div className="min-w-72 flex-1">
            <CategorySelect
              categories={categories}
              defaultValue={editingRule?.category_id ?? null}
              emptyLabel="Kategori seçin"
              id="min-quantity-category"
              label="Kategori"
              name="categoryId"
            />
          </div>
        ) : null}
        {scopeType === "price" ? (
          <>
            <div className="w-44">
              <label className={labelClass} htmlFor="min-qty-price-above">
                Alt Sınır (TL)
              </label>
              <input
                className={inputClass}
                defaultValue={editingRule?.price_above ?? ""}
                id="min-qty-price-above"
                inputMode="decimal"
                min={0}
                name="priceAbove"
                placeholder="0"
                step="any"
                type="number"
              />
            </div>
            <div className="w-44">
              <label className={labelClass} htmlFor="min-qty-price-below">
                Üst Sınır (TL)
              </label>
              <input
                className={inputClass}
                defaultValue={editingRule?.price_below ?? ""}
                id="min-qty-price-below"
                inputMode="decimal"
                min={0}
                name="priceBelow"
                placeholder="10"
                step="any"
                type="number"
              />
            </div>
          </>
        ) : null}
      </div>

      <div className="flex flex-wrap items-end gap-4">
        <div className="w-40">
          <label className={labelClass} htmlFor="min-qty-quantity">
            Min. Adet
          </label>
          <input
            className={inputClass}
            defaultValue={editingRule?.min_quantity ?? ""}
            id="min-qty-quantity"
            inputMode="numeric"
            min={1}
            name="minQuantity"
            placeholder="500"
            required
            step={1}
            type="number"
          />
        </div>
        <label className="flex items-center gap-2 pb-2.5 text-sm font-medium text-zinc-700">
          <input
            className="size-4 accent-orange-600"
            defaultChecked={editingRule ? editingRule.is_active === 1 : true}
            name="isActive"
            type="checkbox"
          />
          Aktif
        </label>
        <div className="flex items-center gap-2 pb-0.5">
          <button className={primaryButtonClass} disabled={pending} type="submit">
            {pending
              ? "Kaydediliyor..."
              : editingRule
                ? "Kuralı Güncelle"
                : "Kural Ekle"}
          </button>
          {editingRule ? (
            <button
              className="rounded-sm border border-line-strong bg-paper px-4 py-2.5 text-sm font-semibold text-ink transition hover:border-ink/40 hover:bg-surface"
              onClick={onEditDone}
              type="button"
            >
              Vazgeç
            </button>
          ) : null}
        </div>
      </div>

      <p className="text-xs text-zinc-500">
        Ürün kuralı kategori ve fiyat kurallarını, kategori kuralı da fiyat
        kurallarını geçersiz kılar; kategori kuralı alt kategorileri de
        kapsar. Fiyat aralığında alt sınır dahildir, üst sınır dahil değildir
        (örn. üst sınır 10 TL → 10 TL altındaki ürünler). Kuralı geçerli
        ürünlerde minimum adet otomatik seçilir ve altına düşürülemez.
      </p>
      {state.error ? (
        <p className={errorTextClass}>{state.error}</p>
      ) : state.message ? (
        <p className="text-sm font-medium text-emerald-700">{state.message}</p>
      ) : null}
    </form>
  );
}

function DeleteMinQuantityRuleForm({ rule }: { rule: AdminMinQuantityRule }) {
  const [state, formAction, pending] = useActionState(
    deleteMinQuantityRuleAction,
    {} as MinQuantityActionState
  );

  return (
    <div>
      <form
        action={formAction}
        onSubmit={(event) => {
          if (!window.confirm("Bu minimum adet kuralı silinsin mi?")) {
            event.preventDefault();
          }
        }}
      >
        <input name="ruleId" type="hidden" value={rule.id} />
        <button
          className="rounded-lg border border-red-200 bg-white px-3 py-1.5 text-sm font-semibold text-red-600 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-60"
          disabled={pending}
          type="submit"
        >
          Sil
        </button>
      </form>
      {state.error ? (
        <p className={`${errorTextClass} mt-1`}>{state.error}</p>
      ) : null}
    </div>
  );
}

export function MinQuantityRulesManager({
  categories,
  products,
  rules,
}: {
  categories: CategoryOption[];
  products: ProductOption[];
  rules: AdminMinQuantityRule[];
}) {
  const [editingId, setEditingId] = useState<number | null>(null);
  const [scopeType, setScopeType] = useState<ScopeType>("product");
  const editingRule = rules.find((rule) => rule.id === editingId) ?? null;
  const categoryName = new Map(
    categories.map((category) => [category.id, category.name])
  );

  function startEdit(rule: AdminMinQuantityRule) {
    setEditingId(rule.id);
    setScopeType(
      rule.product_id !== null
        ? "product"
        : rule.category_id !== null
          ? "category"
          : "price"
    );
  }

  function scopeLabel(rule: AdminMinQuantityRule): string {
    if (rule.product_id !== null) {
      const name = rule.product_name ?? `Ürün #${rule.product_id}`;
      return `Ürün: ${name}${rule.product_code ? ` (${rule.product_code})` : ""}`;
    }
    if (rule.category_id !== null) {
      return `Kategori: ${
        categoryName.get(rule.category_id) ?? `Kategori #${rule.category_id}`
      }`;
    }
    if (rule.price_above !== null && rule.price_below !== null) {
      return `Fiyat: ${formatPrice(rule.price_above)} – ${formatPrice(rule.price_below)} arası`;
    }
    if (rule.price_above !== null) {
      return `Fiyat: ${formatPrice(rule.price_above)} ve üzeri`;
    }
    if (rule.price_below !== null) {
      return `Fiyat: ${formatPrice(rule.price_below)} altı`;
    }
    return "Tüm ürünler";
  }

  return (
    <div className="space-y-6">
      <MinQuantityRuleForm
        categories={categories}
        editingRule={editingRule}
        onEditDone={() => setEditingId(null)}
        onScopeTypeChange={setScopeType}
        products={products}
        scopeType={scopeType}
      />

      {rules.length === 0 ? (
        <p className="rounded-lg border border-dashed border-zinc-300 bg-zinc-50 px-4 py-8 text-center text-sm text-zinc-500">
          Henüz minimum sipariş adeti kuralı tanımlanmadı.
        </p>
      ) : (
        <ul className="divide-y divide-zinc-100 rounded-2xl border border-zinc-200 bg-white">
          {rules.map((rule) => (
            <li
              className="flex flex-wrap items-center gap-3 px-5 py-4"
              key={rule.id}
            >
              <div className="min-w-48 flex-1">
                <p className="font-medium text-zinc-900">{scopeLabel(rule)}</p>
                <p className="text-xs text-zinc-500">
                  Güncellenme: {rule.updated_at}
                </p>
              </div>
              <span className="rounded-sm bg-orange-50 px-2 py-1 font-mono text-sm font-semibold text-orange-700">
                Min. {rule.min_quantity.toLocaleString("tr-TR")} adet
              </span>
              <span
                className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                  rule.is_active === 1
                    ? "bg-emerald-50 text-emerald-700"
                    : "bg-zinc-100 text-zinc-500"
                }`}
              >
                {rule.is_active === 1 ? "Aktif" : "Pasif"}
              </span>
              <button
                className="rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-sm font-semibold text-zinc-700 transition hover:bg-zinc-50"
                onClick={() => startEdit(rule)}
                type="button"
              >
                Düzenle
              </button>
              <DeleteMinQuantityRuleForm rule={rule} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
