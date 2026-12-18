"use client";

import { useActionState, useState } from "react";
import {
  deleteDiscountRuleAction,
  saveDiscountRuleAction,
  type DiscountActionState,
} from "@/app/actions/discounts";
import { CategoryMultiSelect, CategorySelect } from "@/components/admin/category-select";
import {
  errorTextClass,
  inputClass,
  labelClass,
  primaryButtonClass,
} from "@/components/ui/styles";
import type { DiscountRule } from "@/lib/discounts";
import type { CategoryOption } from "@/lib/types";

function RuleForm({
  categories,
  editingRule,
  onEditDone,
}: {
  categories: CategoryOption[];
  editingRule: DiscountRule | null;
  onEditDone: () => void;
}) {
  const [state, formAction, pending] = useActionState(
    saveDiscountRuleAction,
    {} as DiscountActionState
  );

  return (
    <form
      action={formAction}
      className="space-y-4 rounded-2xl border border-zinc-200 bg-white p-5"
      key={state.nonce ?? `rule-${editingRule?.id ?? "new"}`}
    >
      <div className="flex flex-wrap items-end gap-4">
        <div className="min-w-64 flex-1">
          <CategorySelect
            categories={categories}
            defaultValue={editingRule?.category_id ?? null}
            emptyLabel="Tüm Ürünler"
            id="discount-category"
            label="Kapsam"
            name="categoryId"
          />
        </div>
        <div className="w-36">
          <label className={labelClass} htmlFor="discount-percent">
            İndirim (%)
          </label>
          <input
            className={inputClass}
            defaultValue={editingRule?.percent ?? ""}
            id="discount-percent"
            inputMode="decimal"
            max={99}
            min={1}
            name="percent"
            placeholder="20"
            required
            step="any"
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
              ? "Uygulanıyor..."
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
      <CategoryMultiSelect
        categories={categories}
        defaultValue={editingRule?.excluded_category_ids ?? []}
        id="discount-excluded"
        label="Hariç Tutulacak Kategoriler"
        name="excludedCategoryIds"
        placeholder="Hariç tutulacak kategori ara (boş = kapsamın tamamına uygulanır)"
      />
      <p className="text-xs text-zinc-500">
        Kapsam seçilmezse indirim tüm ürünlere uygulanır. Kategori seçilirse
        indirim o kategori ve alt kategorilerindeki ürünleri kapsar; kategori
        kuralı, genel kuraldan önceliklidir. Hariç tutulan bir kategori ve onun
        alt kategorilerindeki ürünlere bu kuralın indirimi uygulanmaz.
      </p>
      {state.error ? (
        <p className={errorTextClass}>{state.error}</p>
      ) : state.message ? (
        <p className="text-sm font-medium text-emerald-700">{state.message}</p>
      ) : null}
    </form>
  );
}

function DeleteRuleForm({ rule }: { rule: DiscountRule }) {
  const [state, formAction, pending] = useActionState(
    deleteDiscountRuleAction,
    {} as DiscountActionState
  );

  return (
    <div>
      <form
        action={formAction}
        onSubmit={(event) => {
          if (
            !window.confirm(
              "Bu indirim kuralı silinsin mi? Kapsamındaki tüm ürün fiyatları eski haline dönecek."
            )
          ) {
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

export function DiscountRulesManager({
  categories,
  rules,
}: {
  categories: CategoryOption[];
  rules: DiscountRule[];
}) {
  const [editingId, setEditingId] = useState<number | null>(null);
  const editingRule = rules.find((rule) => rule.id === editingId) ?? null;
  const categoryName = new Map(
    categories.map((category) => [category.id, category.name])
  );

  function scopeLabel(rule: DiscountRule): string {
    if (rule.category_id === null) return "Tüm Ürünler";
    const name = categoryName.get(rule.category_id);
    return name ?? `Kategori #${rule.category_id}`;
  }

  return (
    <div className="space-y-6">
      <RuleForm
        categories={categories}
        editingRule={editingRule}
        onEditDone={() => setEditingId(null)}
      />

      {rules.length === 0 ? (
        <p className="rounded-lg border border-dashed border-zinc-300 bg-zinc-50 px-4 py-8 text-center text-sm text-zinc-500">
          Henüz indirim kuralı tanımlanmadı.
        </p>
      ) : (
        <ul className="divide-y divide-zinc-100 rounded-2xl border border-zinc-200 bg-white">
          {rules.map((rule) => (
            <li
              className="flex flex-wrap items-center gap-3 px-5 py-4"
              key={rule.id}
            >
              <div className="min-w-48 flex-1">
                <p className="font-medium text-zinc-900">
                  {scopeLabel(rule)}
                </p>
                <p className="text-xs text-zinc-500">
                  Güncellenme: {rule.updated_at}
                </p>
                {rule.excluded_category_ids.length > 0 ? (
                  <p className="mt-0.5 text-xs text-zinc-500">
                    Hariç:{" "}
                    {rule.excluded_category_ids
                      .map((id) => categoryName.get(id) ?? `Kategori #${id}`)
                      .join(", ")}
                  </p>
                ) : null}
              </div>
              <span className="rounded-sm bg-orange-50 px-2 py-1 font-mono text-sm font-semibold text-orange-700">
                %{rule.percent}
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
                onClick={() => setEditingId(rule.id)}
                type="button"
              >
                Düzenle
              </button>
              <DeleteRuleForm rule={rule} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
