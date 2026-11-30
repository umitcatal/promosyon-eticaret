"use client";

import { useActionState, useState } from "react";
import {
  saveProductAffixSettingsAction,
  type AdminActionState,
} from "@/app/actions/admin";
import { inputClass, labelClass } from "@/components/ui/styles";
import {
  DEFAULT_PRODUCT_AFFIX_SETTINGS,
  formatProductIdentity,
  normalizeProductAffixSettings,
  type ProductAffixMode,
  type ProductAffixSettings,
} from "@/lib/product-affix";

const initialState: AdminActionState = {};

export function ProductAffixForm({ settings }: { settings: ProductAffixSettings }) {
  const [state, action, pending] = useActionState(
    saveProductAffixSettingsAction,
    initialState
  );
  const [affix, setAffix] = useState(settings.affix);
  const [mode, setMode] = useState<ProductAffixMode>(settings.mode);
  const normalized = normalizeProductAffixSettings({ affix, mode });
  const preview = formatProductIdentity(
    "Promosyon Kalem",
    "AL-218",
    normalized ?? DEFAULT_PRODUCT_AFFIX_SETTINGS
  );

  return (
    <form action={action} className="space-y-4" key={state.nonce ?? "product-affix"}>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className={labelClass} htmlFor="productAffix">
            Marka Kodu Ön/Son Eki
          </label>
          <input
            autoCapitalize="characters"
            className={inputClass}
            defaultValue={settings.affix}
            id="productAffix"
            maxLength={12}
            name="productAffix"
            onChange={(event) => setAffix(event.target.value)}
            pattern="[A-Za-z0-9]{1,12}"
            placeholder="Örn. KP"
            type="text"
          />
          <p className="mt-1 text-xs leading-5 text-zinc-500">
            1–12 ASCII harf veya rakam. Boş bırakılırsa biçimlendirme kapanır.
          </p>
        </div>

        <div>
          <label className={labelClass} htmlFor="productAffixMode">
            Ek Konumu
          </label>
          <select
            className={inputClass}
            defaultValue={settings.mode}
            id="productAffixMode"
            name="productAffixMode"
            onChange={(event) =>
              setMode(event.target.value as ProductAffixMode)
            }
          >
            <option value="prefix">Ön ek (KP-AL-218)</option>
            <option value="suffix">Son ek (AL-218-KP)</option>
          </select>
          <p className="mt-1 text-xs leading-5 text-zinc-500">
            Kod ile ek arasına otomatik olarak bir tire eklenir.
          </p>
        </div>
      </div>

      <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-4">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-zinc-500">
          Mağaza Önizlemesi
        </p>
        <p className="mt-2 break-words text-sm font-bold text-zinc-900">
          {preview.name}
        </p>
        <p className="mt-1 text-sm text-zinc-600">Ürün kodu: {preview.code}</p>
        {!normalized ? (
          <p className="mt-2 text-xs font-medium text-red-600">
            Ön/son ek yalnızca 1–12 ASCII harf veya rakam içerebilir.
          </p>
        ) : null}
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
