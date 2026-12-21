"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useActionState } from "react";
import { useRouter } from "next/navigation";
import {
  Check,
  Copy,
  ExternalLink,
  Loader2,
  Plus,
  Save,
  FilePlus2,
} from "lucide-react";
import {
  fetchCatalogSectionsAction,
  generateCatalogAction,
  saveCatalogDraftAction,
  type CatalogActionState,
} from "@/app/actions/catalog";
import { CatalogFieldToggles } from "@/components/admin/catalog-field-toggles";
import { CatalogHistory } from "@/components/admin/catalog-history";
import { CatalogLivePreview } from "@/components/admin/catalog-live-preview";
import { CatalogScopePicker } from "@/components/admin/catalog-scope-picker";
import { inputClass, labelClass } from "@/components/ui/styles";
import type {
  CatalogLoadResult,
  CatalogProductOption,
} from "@/lib/catalog-products";
import type { CatalogListItem } from "@/lib/catalog-store";
import {
  DEFAULT_CATALOG_CONFIG,
  type CatalogConfig,
} from "@/lib/catalog-types";
import type { CategoryOption } from "@/lib/types";

export type CatalogSitePreview = {
  siteName: string;
  logoUrl: string | null;
  website: string;
  email: string | null;
  phone: string | null;
};

function CopyUrlButton({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Pano izni yoksa sessizce geç.
    }
  }

  return (
    <div className="mt-3 flex items-center gap-1.5 rounded-sm border border-emerald-200 bg-emerald-50 p-2">
      <input
        className="min-w-0 flex-1 rounded-sm border border-line-strong bg-paper px-2 py-1 font-mono text-xs outline-none"
        readOnly
        value={url}
        onFocus={(event) => event.target.select()}
      />
      <button
        aria-label="Adresi kopyala"
        className="shrink-0 cursor-pointer rounded-sm border border-line-strong bg-paper p-1.5 text-ink transition hover:border-ink/40"
        onClick={() => void copy()}
        title="Kopyala"
        type="button"
      >
        {copied ? (
          <Check className="size-3.5 text-emerald-600" />
        ) : (
          <Copy className="size-3.5" />
        )}
      </button>
      <a
        aria-label="Yeni sekmede aç"
        className="shrink-0 rounded-sm border border-line-strong bg-paper p-1.5 text-ink transition hover:border-ink/40"
        href={url}
        rel="noreferrer"
        target="_blank"
      >
        <ExternalLink className="size-3.5" />
      </a>
    </div>
  );
}

export function CatalogManager({
  categories,
  catalogs,
  productOptions,
  site,
}: {
  categories: CategoryOption[];
  catalogs: CatalogListItem[];
  productOptions: CatalogProductOption[];
  site: CatalogSitePreview;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<"builder" | "history">("builder");
  const [config, setConfig] = useState<CatalogConfig>(DEFAULT_CATALOG_CONFIG);
  const [title, setTitle] = useState("");
  const [catalogId, setCatalogId] = useState<number | null>(null);
  const [result, setResult] = useState<CatalogLoadResult | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [generatedUrl, setGeneratedUrl] = useState<string | null>(null);
  const [editNotice, setEditNotice] = useState<string | null>(null);

  const [saveState, saveAction, savePending] = useActionState(
    saveCatalogDraftAction,
    {} as CatalogActionState
  );
  const [genState, genAction, genPending] = useActionState(
    generateCatalogAction,
    {} as CatalogActionState
  );

  const [handledSaveNonce, setHandledSaveNonce] = useState<string | null>(null);
  const [handledGenNonce, setHandledGenNonce] = useState<string | null>(null);

  // En son taslak sayfa yenilenince otomatik geri yüklenir.
  useEffect(() => {
    const draft = catalogs.find((item) => item.status === "draft");
    if (!draft) return;
    setConfig(draft.config);
    setTitle(draft.title);
    setCatalogId(draft.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (genState.nonce && genState.nonce !== handledGenNonce) {
    setHandledGenNonce(genState.nonce);
    if (genState.catalogId) setCatalogId(genState.catalogId);
    if (genState.url) setGeneratedUrl(genState.url);
  }
  if (saveState.nonce && saveState.nonce !== handledSaveNonce) {
    setHandledSaveNonce(saveState.nonce);
    if (saveState.catalogId) setCatalogId(saveState.catalogId);
  }

  useEffect(() => {
    if (genState.nonce) router.refresh();
  }, [genState.nonce, router]);

  useEffect(() => {
    if (saveState.nonce) router.refresh();
  }, [saveState.nonce, router]);

  const requestSeq = useRef(0);
  const configJson = useMemo(() => JSON.stringify(config), [config]);

  useEffect(() => {
    const seq = ++requestSeq.current;
    const timer = setTimeout(() => {
      setPreviewLoading(true);
      setPreviewError(null);
      fetchCatalogSectionsAction(config)
        .then((sections) => {
          if (requestSeq.current === seq) setResult(sections);
        })
        .catch((error: unknown) => {
          if (requestSeq.current === seq) {
            setResult(null);
            setPreviewError((error as Error).message);
          }
        })
        .finally(() => {
          if (requestSeq.current === seq) setPreviewLoading(false);
        });
    }, 350);
    return () => clearTimeout(timer);
  }, [config]);

  function startNew() {
    setConfig(DEFAULT_CATALOG_CONFIG);
    setTitle("");
    setCatalogId(null);
    setGeneratedUrl(null);
    setEditNotice(null);
  }

  function editCatalog(item: CatalogListItem) {
    setConfig(item.config);
    setTitle(item.title);
    setCatalogId(item.id);
    setGeneratedUrl(null);
    setEditNotice(`"${item.title}" ayarları yüklendi.`);
    setTab("builder");
  }

  const busy = savePending || genPending;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1 rounded-xl bg-zinc-100 p-1">
          <button
            className={`rounded-lg px-4 py-1.5 text-sm font-semibold transition ${
              tab === "builder"
                ? "bg-white text-zinc-900 shadow-sm"
                : "text-zinc-500 hover:text-zinc-800"
            }`}
            onClick={() => setTab("builder")}
            type="button"
          >
            Oluştur
          </button>
          <button
            className={`rounded-lg px-4 py-1.5 text-sm font-semibold transition ${
              tab === "history"
                ? "bg-white text-zinc-900 shadow-sm"
                : "text-zinc-500 hover:text-zinc-800"
            }`}
            onClick={() => setTab("history")}
            type="button"
          >
            Geçmiş ({catalogs.length})
          </button>
        </div>
        {tab === "builder" ? (
          <button
            className="inline-flex items-center gap-1.5 rounded-sm border border-line-strong bg-paper px-3 py-2 text-sm font-semibold text-ink transition hover:border-ink/40 hover:bg-surface"
            onClick={startNew}
            type="button"
          >
            <Plus className="size-4" />
            Yeni katalog
          </button>
        ) : null}
      </div>

      {tab === "history" ? (
        <CatalogHistory items={catalogs} onEdit={editCatalog} />
      ) : null}

      {tab === "history" ? null : (
        <form action={genAction} className="space-y-4">
          <input name="catalogId" type="hidden" value={catalogId ?? ""} />
          <input name="configJson" type="hidden" value={configJson} />

          {editNotice ? (
            <p className="rounded-sm border border-sky-200 bg-sky-50 px-3 py-2 text-sm font-medium text-sky-800">
              {editNotice}
            </p>
          ) : null}

          <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,430px)_minmax(0,1fr)]">
            <div className="space-y-4">
              <div className="rounded-2xl border border-zinc-200 bg-white p-5">
                <label className={labelClass} htmlFor="catalog-title">
                  Katalog adı (saklama için)
                </label>
                <input
                  className={inputClass}
                  id="catalog-title"
                  name="title"
                  onChange={(event) => setTitle(event.target.value)}
                  placeholder="Örn: 2026 Yeni Yıl Kataloğu - Müşteri A"
                  value={title}
                />
              </div>

              <div className="rounded-2xl border border-zinc-200 bg-white p-5">
                <p className="text-sm font-bold text-zinc-800">Kapsam</p>
                <p className="mb-4 mt-0.5 text-xs leading-5 text-zinc-500">
                  Kataloğa hangi ürünlerin gireceğini seçin.
                </p>
                <CatalogScopePicker
                  categories={categories}
                  onChange={(scope) => setConfig({ ...config, scope })}
                  productOptions={productOptions}
                  scope={config.scope}
                />
              </div>

              <div className="rounded-2xl border border-zinc-200 bg-white p-5">
                <CatalogFieldToggles
                  config={config}
                  onChange={setConfig}
                />
              </div>

              <div className="rounded-2xl border border-zinc-200 bg-white p-5">
                <div className="space-y-3">
                  {genState.error ? (
                    <p className="text-sm font-medium text-red-700">
                      {genState.error}
                    </p>
                  ) : null}
                  {saveState.error ? (
                    <p className="text-sm font-medium text-red-700">
                      {saveState.error}
                    </p>
                  ) : null}
                  {genState.ok ? (
                    <p className="text-sm font-medium text-emerald-700">
                      {genState.message}
                    </p>
                  ) : saveState.ok ? (
                    <p className="text-sm font-medium text-emerald-700">
                      {saveState.message}
                    </p>
                  ) : null}
                  {generatedUrl ? <CopyUrlButton url={generatedUrl} /> : null}

                  <div className="grid grid-cols-2 gap-3">
                    <button
                      className="inline-flex items-center justify-center gap-2 rounded-sm border border-line-strong bg-paper px-4 py-2.5 text-sm font-semibold text-ink transition hover:border-ink/40 hover:bg-surface disabled:cursor-not-allowed disabled:opacity-60"
                      disabled={busy}
                      formAction={saveAction}
                      type="submit"
                    >
                      {savePending ? (
                        <Loader2 className="size-4 animate-spin" />
                      ) : (
                        <Save className="size-4" />
                      )}
                      Taslağı Kaydet
                    </button>
                    <button
                      className="inline-flex items-center justify-center gap-2 rounded-sm bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-orange-700 disabled:cursor-not-allowed disabled:opacity-60"
                      disabled={busy}
                      type="submit"
                    >
                      {genPending ? (
                        <Loader2 className="size-4 animate-spin" />
                      ) : (
                        <FilePlus2 className="size-4" />
                      )}
                      PDF Oluştur
                    </button>
                  </div>
                  <p className="text-xs leading-5 text-zinc-500">
                    &quot;PDF Oluştur&quot; sunucuda üretir, dosyayı kaydeder ve
                    kalıcı bir adres verir. Büyük kataloglarda bu işlem birkaç
                    saniye sürebilir.
                  </p>
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-zinc-200 bg-white p-5 xl:sticky xl:top-4">
              <p className="text-sm font-bold text-zinc-800">Canlı Önizleme</p>
              <p className="mb-4 mt-0.5 text-xs leading-5 text-zinc-500">
                A4 sayfa düzeninin yaklaşık görünümü. Kesin sonuç için
                &quot;PDF Önizle&quot; butonunu kullanın.
              </p>
              <CatalogLivePreview
                config={config}
                error={previewError}
                loading={previewLoading}
                result={result}
                site={site}
              />
            </div>
          </div>
        </form>
      )}
    </div>
  );
}
