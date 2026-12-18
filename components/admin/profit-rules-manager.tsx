"use client";

import { useActionState, useState } from "react";
import {
  deleteProfitRuleAction,
  saveProfitRuleAction,
  type DiscountActionState,
} from "@/app/actions/discounts";
import {
  CategoryMultiSelect,
  CategorySelect,
} from "@/components/admin/category-select";
import {
  errorTextClass,
  inputClass,
  labelClass,
  primaryButtonClass,
} from "@/components/ui/styles";
import type { ProfitRule } from "@/lib/discounts";
import type { CategoryOption } from "@/lib/types";

function ProfitRuleForm({
  categories,
  editingRule,
  onEditDone,
}: {
  categories: CategoryOption[];
  editingRule: ProfitRule | null;
  onEditDone: () => void;
}) {
  const [state, formAction, pending] = useActionState(
    saveProfitRuleAction,
    {} as DiscountActionState
  );

  return (
    <form
      action={formAction}
      className="space-y-4 rounded-2xl border border-zinc-200 bg-white p-5"
      key={state.nonce ?? `profit-rule-${editingRule?.id ?? "new"}`}
    >
      <div className="flex flex-wrap items-end gap-4">
        <div className="min-w-64 flex-1">
          <CategorySelect
            categories={categories}
            defaultValue={editingRule?.category_id ?? null}
            emptyLabel="Tüm Ürünler"
            id="profit-category"
            label="Kapsam"
            name="categoryId"
          />
        </div>
        <div className="w-36">
          <label className={labelClass} htmlFor="profit-percent">
            Kâr (%)
          </label>
          <input
            className={inputClass}
            defaultValue={editingRule?.percent ?? ""}
            id="profit-percent"
            inputMode="decimal"
            max={1000}
            min={0.01}
            name="percent"
            placeholder="10"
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
                : "Kâr Kuralı Ekle"}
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
        id="profit-excluded"
        label="Hariç Tutulacak Kategoriler"
        name="excludedCategoryIds"
        placeholder="Hariç tutulacak kategori ara (boş = kapsamın tamamına uygulanır)"
      />
      <p className="text-xs text-zinc-500">
        Kapsam seçilmezse kâr tüm ürünlere eklenir. Kategori seçilirse kâr o
        kategori ve alt kategorilerindeki ürünlerin kaynak fiyatına eklenir.
        İndirim kuralı da varsa önce kâr eklenir, ardından indirim uygulanır.
        XML fiyat güncellemelerinde kâr yeniden hesaplanır; kural silindiğinde
        ürünler kâr öncesi fiyatlarına döner.
      </p>
      {state.error ? (
        <p className={errorTextClass}>{state.error}</p>
      ) : state.message ? (
        <p className="text-sm font-medium text-emerald-700">{state.message}</p>
      ) : null}
    </form>
  );
}

function DeleteProfitRuleForm({ rule }: { rule: ProfitRule }) {
  const [state, formAction, pending] = useActionState(
    deleteProfitRuleAction,
    {} as DiscountActionState
  );

  return (
    <div>
      <form
        action={formAction}
        onSubmit={(event) => {
          if (
            !window.confirm(
              "Bu kâr kuralı silinsin mi? Kapsamındaki ürün fiyatları kâr öncesi haline dönecek."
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

export function ProfitRulesManager({
  categories,
  rules,
}: {
  categories: CategoryOption[];
  rules: ProfitRule[];
}) {
  const [editingId, setEditingId] = useState<number | null>(null);
  const editingRule = rules.find((rule) => rule.id === editingId) ?? null;
  const categoryName = new Map(
    categories.map((category) => [category.id, category.name])
  );

  function scopeLabel(rule: ProfitRule): string {
    if (rule.category_id === null) return "Tüm Ürünler";
    const name = categoryName.get(rule.category_id);
    return name ?? `Kategori #${rule.category_id}`;
  }

  return (
    <div className="space-y-6">
      <ProfitRuleForm
        categories={categories}
        editingRule={editingRule}
        onEditDone={() => setEditingId(null)}
      />

      {rules.length === 0 ? (
        <p className="rounded-lg border border-dashed border-zinc-300 bg-zinc-50 px-4 py-8 text-center text-sm text-zinc-500">
          Henüz kâr kuralı tanımlanmadı.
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
              <span className="rounded-sm bg-emerald-50 px-2 py-1 font-mono text-sm font-semibold text-emerald-700">
                +%{rule.percent}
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
              <DeleteProfitRuleForm rule={rule} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
