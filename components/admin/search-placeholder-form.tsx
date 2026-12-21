"use client";

import { useActionState, useState } from "react";
import { Search } from "lucide-react";
import {
  saveSearchPlaceholderSettingsAction,
  type AdminActionState,
} from "@/app/actions/admin";
import { inputClass, labelClass } from "@/components/ui/styles";
import { useTypewriterPlaceholder } from "@/components/search/use-typewriter-placeholder";
import {
  DEFAULT_SEARCH_HINTS,
  SEARCH_HINT_MAX_COUNT,
  SEARCH_HINT_MAX_LENGTH,
  parseSearchHintsText,
  type SearchPlaceholderSettings,
} from "@/lib/search-placeholder";

const initialState: AdminActionState = {};

export function SearchPlaceholderForm({
  settings,
}: {
  settings: SearchPlaceholderSettings;
}) {
  const [state, action, pending] = useActionState(
    saveSearchPlaceholderSettingsAction,
    initialState
  );
  const [enabled, setEnabled] = useState(settings.enabled);
  const [hintsText, setHintsText] = useState(settings.hints.join("\n"));

  const parsed = parseSearchHintsText(hintsText);
  const previewHints =
    "error" in parsed || parsed.hints.length === 0
      ? [...DEFAULT_SEARCH_HINTS]
      : parsed.hints;
  const previewText = useTypewriterPlaceholder({
    enabled,
    hints: previewHints,
  });

  return (
    <form action={action} className="space-y-4" key={state.nonce ?? "search-placeholder"}>
      <label className="flex items-center gap-2 text-sm text-zinc-700">
        <input
          className="h-4 w-4 rounded border-zinc-300 accent-orange-600"
          defaultChecked={settings.enabled}
          name="searchPlaceholderEnabled"
          onChange={(event) => setEnabled(event.target.checked)}
          type="checkbox"
        />
        Arama kutusunda yazılıp silinen animasyonlu metni göster
      </label>

      <div>
        <label className={labelClass} htmlFor="searchPlaceholderHints">
          Arama Metinleri
        </label>
        <textarea
          className={inputClass}
          defaultValue={settings.hints.join("\n")}
          id="searchPlaceholderHints"
          maxLength={SEARCH_HINT_MAX_COUNT * (SEARCH_HINT_MAX_LENGTH + 1)}
          name="searchPlaceholderHints"
          onChange={(event) => setHintsText(event.target.value)}
          placeholder={"Ürün ara\nKategori ara\nKod ile ürün ara"}
          rows={5}
        />
        <p className="mt-1 text-xs leading-5 text-zinc-500">
          Her satıra bir metin yazın. Metinler sırayla harf harf yazılıp
          silinerek arama kutusunun dikkat çekmesi sağlanır. En fazla{" "}
          {SEARCH_HINT_MAX_COUNT} metin, her metin en fazla{" "}
          {SEARCH_HINT_MAX_LENGTH} karakter olabilir.
        </p>
      </div>

      <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-4">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-zinc-500">
          Arama Kutusu Önizlemesi
        </p>
        <div className="mt-2 flex items-center gap-2 rounded-sm border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-400">
          <Search aria-hidden="true" className="size-4 shrink-0 text-zinc-400" />
          <span className="min-h-5 flex-1 truncate leading-5">{previewText}</span>
        </div>
        <p className="mt-2 text-xs text-zinc-500">
          Animasyon kapalıyken arama kutusunda &quot;Ürün, kategori veya kod
          ara&quot; sabit metni görünür.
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
