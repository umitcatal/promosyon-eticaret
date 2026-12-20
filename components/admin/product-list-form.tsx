"use client";

import { useActionState } from "react";
import {
  saveProductListSettingsAction,
  type AdminActionState,
} from "@/app/actions/admin";
import { inputClass, labelClass } from "@/components/ui/styles";
import {
  MAX_PRODUCT_PAGE_SIZE,
  MIN_PRODUCT_PAGE_SIZE,
  type ProductListSettings,
} from "@/lib/product-list-settings";

const initialState: AdminActionState = {};

const modeOptionClass =
  "flex cursor-pointer items-start gap-3 rounded-lg border border-zinc-200 p-4 transition-colors has-[:checked]:border-orange-600 has-[:checked]:bg-orange-50";

export function ProductListForm({ settings }: { settings: ProductListSettings }) {
  const [state, action, pending] = useActionState(
    saveProductListSettingsAction,
    initialState
  );

  return (
    <form action={action} className="space-y-5">
      <fieldset>
        <legend className={labelClass}>Listeleme Modu</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className={modeOptionClass}>
            <input
              className="mt-0.5 accent-orange-600"
              defaultChecked={settings.mode === "pagination"}
              name="mode"
              type="radio"
              value="pagination"
            />
            <span>
              <span className="block text-sm font-semibold text-zinc-900">
                Sayfalama
              </span>
              <span className="mt-1 block text-xs leading-5 text-zinc-500">
                Ürünler sayfa numaralarıyla listelenir; ziyaretçi sayfalar
                arasında gezinir.
              </span>
            </span>
          </label>

          <label className={modeOptionClass}>
            <input
              className="mt-0.5 accent-orange-600"
              defaultChecked={settings.mode === "infinite"}
              name="mode"
              type="radio"
              value="infinite"
            />
            <span>
              <span className="block text-sm font-semibold text-zinc-900">
                Sonsuz Kaydırma
              </span>
              <span className="mt-1 block text-xs leading-5 text-zinc-500">
                Ziyaretçi sayfanın sonuna geldikçe yeni ürünler otomatik
                yüklenir.
              </span>
            </span>
          </label>
        </div>
      </fieldset>

      <div className="max-w-xs">
        <label className={labelClass} htmlFor="productListPageSize">
          Bir Seferde Yüklenen Ürün Sayısı
        </label>
        <input
          className={inputClass}
          defaultValue={settings.pageSize}
          id="productListPageSize"
          inputMode="numeric"
          max={MAX_PRODUCT_PAGE_SIZE}
          min={MIN_PRODUCT_PAGE_SIZE}
          name="pageSize"
          type="number"
        />
        <p className="mt-1 text-xs leading-5 text-zinc-500">
          Sayfalama modunda sayfa başına, sonsuz kaydırmada her yüklemede
          gösterilen ürün sayısı. {MIN_PRODUCT_PAGE_SIZE}–
          {MAX_PRODUCT_PAGE_SIZE} arası.
        </p>
      </div>

      {state.message ? (
        <p className="text-sm font-medium text-green-700">{state.message}</p>
      ) : null}
      {state.error ? (
        <p className="text-sm font-medium text-red-600">{state.error}</p>
      ) : null}

      <button
        className="inline-flex items-center justify-center rounded-lg bg-orange-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-orange-700 disabled:cursor-not-allowed disabled:opacity-60"
        disabled={pending}
        type="submit"
      >
        {pending ? "Kaydediliyor..." : "Kaydet"}
      </button>
    </form>
  );
}
