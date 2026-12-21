"use client";

import { useEffect, useState } from "react";
import { useActionState } from "react";
import { useRouter } from "next/navigation";
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Loader2,
  Pencil,
  RefreshCw,
  Trash2,
} from "lucide-react";
import {
  deleteCatalogAction,
  generateCatalogAction,
  setCatalogAccessAction,
  type CatalogActionState,
} from "@/app/actions/catalog";
import { labelClass } from "@/components/ui/styles";import { formatDateTime } from "@/lib/format";
import type { CatalogListItem } from "@/lib/catalog-store";

const STATUS_LABELS: Record<CatalogListItem["status"], string> = {
  draft: "Taslak",
  generating: "Üretiliyor",
  ready: "Hazır",
  error: "Hata",
};

const STATUS_CLASSES: Record<CatalogListItem["status"], string> = {
  draft: "bg-zinc-100 text-zinc-600",
  generating: "bg-amber-50 text-amber-700",
  ready: "bg-emerald-50 text-emerald-700",
  error: "bg-red-50 text-red-700",
};

function formatSize(bytes: number | null): string {
  if (bytes === null) return "-";
  if (bytes < 1024) return `${bytes} B`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function CatalogUrl({
  url,
  tokenUrl,
}: {
  url: string;
  tokenUrl?: string;
}) {
  const [copied, setCopied] = useState(false);

  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Pano izni yoksa sessizce geç.
    }
  }

  const shown = tokenUrl ?? url;
  return (
    <div className="flex items-center gap-1.5">
      <input
        className="w-full min-w-0 rounded-sm border border-line-strong bg-paper px-2 py-1 font-mono text-xs text-ink outline-none"
        readOnly
        value={shown}
        onFocus={(event) => event.target.select()}
      />
      <button
        aria-label="Adresi kopyala"
        className="shrink-0 cursor-pointer rounded-sm border border-line-strong p-1.5 text-ink-muted transition hover:border-ink/40 hover:text-ink"
        onClick={() => void copy(shown)}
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
        className="shrink-0 rounded-sm border border-line-strong p-1.5 text-ink-muted transition hover:border-ink/40 hover:text-ink"
        href={shown}
        rel="noreferrer"
        target="_blank"
        title="Aç"
      >
        <ExternalLink className="size-3.5" />
      </a>
      <a
        aria-label="İndir"
        className="shrink-0 rounded-sm border border-line-strong p-1.5 text-ink-muted transition hover:border-ink/40 hover:text-ink"
        download
        href={shown}
        title="İndir"
      >
        <Download className="size-3.5" />
      </a>
    </div>
  );
}

function AccessPolicyForm({ item }: { item: CatalogListItem }) {
  const router = useRouter();
  const [state, action, pending] = useActionState(
    setCatalogAccessAction,
    {} as CatalogActionState
  );
  const [policy, setPolicy] = useState<"public" | "token">(item.access_policy);
  const [expiryDays, setExpiryDays] = useState("");
  const [rotate, setRotate] = useState(false);

  useEffect(() => {
    if (state.nonce) router.refresh();
  }, [state.nonce, router]);

  return (
    <form action={action} className="space-y-2">
      <input name="catalogId" type="hidden" value={item.id} />
      <div className="flex flex-wrap gap-4">
        <label className="flex items-center gap-2 text-xs font-medium text-zinc-700">
          <input
            checked={policy === "public"}
            className="size-3.5 accent-orange-600"
            name="policy"
            onChange={() => setPolicy("public")}
            type="radio"
            value="public"
          />
          Herkese açık
        </label>
        <label className="flex items-center gap-2 text-xs font-medium text-zinc-700">
          <input
            checked={policy === "token"}
            className="size-3.5 accent-orange-600"
            name="policy"
            onChange={() => setPolicy("token")}
            type="radio"
            value="token"
          />
          Token ile koru
        </label>
        {policy === "token" ? (
          <>
            <label className="flex items-center gap-1.5 text-xs text-zinc-600">
              Geçerlilik (gün)
              <input
                className="w-20 rounded-sm border border-line-strong bg-paper px-2 py-1 text-xs outline-none"
                name="expiryDays"
                onChange={(event) => setExpiryDays(event.target.value)}
                placeholder="Süresiz"
                value={expiryDays}
              />
            </label>
            <label className="flex items-center gap-1.5 text-xs text-zinc-600">
              <input
                checked={rotate}
                className="size-3.5 accent-orange-600"
                name="rotateToken"
                onChange={(event) => setRotate(event.target.checked)}
                type="checkbox"
              />
              Yeni token üret
            </label>
            {item.token_expires_at ? (
              <span className="text-xs text-zinc-500">
                Mevcut bitiş: {formatDateTime(item.token_expires_at)}
              </span>
            ) : null}
          </>
        ) : null}
      </div>
      <div className="flex items-center gap-2">
        <button
          className="cursor-pointer rounded-sm border border-line-strong bg-paper px-3 py-1.5 text-xs font-semibold text-ink transition hover:border-ink/40 hover:bg-surface disabled:cursor-not-allowed disabled:opacity-60"
          disabled={pending}
          type="submit"
        >
          {pending ? (
            <Loader2 className="size-3.5 animate-spin" />
          ) : (
            "Kaydet"
          )}
        </button>
        {state.error ? (
          <span className="text-xs font-medium text-red-700">
            {state.error}
          </span>
        ) : null}
        {state.ok ? (
          <span className="text-xs font-medium text-emerald-700">
            {state.message}
          </span>
        ) : null}
      </div>
      {state.shareUrl ? (
        <div>
          <span className={labelClass}>
            {policy === "token" ? "Paylaşım bağlantısı (token)" : "Bağlantı"}
          </span>
          <CatalogUrl url={state.shareUrl} />
          {state.token ? (
            <p className="mt-1 text-xs leading-5 text-amber-700">
              Bu bağlantıyı yalnızca katalog göndereceğiniz kişiyle paylaşın.
              Token olmadan PDF açılmaz.
            </p>
          ) : null}
        </div>
      ) : null}
    </form>
  );
}

function RegenerateForm({ item }: { item: CatalogListItem }) {
  const router = useRouter();
  const [state, action, pending] = useActionState(
    generateCatalogAction,
    {} as CatalogActionState
  );

  useEffect(() => {
    if (state.nonce) router.refresh();
  }, [state.nonce, router]);

  return (
    <form action={action}>
      <input name="catalogId" type="hidden" value={item.id} />
      <input name="title" type="hidden" value={item.title} />
      <input
        name="configJson"
        type="hidden"
        value={JSON.stringify(item.config)}
      />
      <button
        className="inline-flex cursor-pointer items-center gap-1.5 rounded-sm border border-line-strong bg-paper px-2.5 py-1.5 text-xs font-semibold text-ink transition hover:border-ink/40 hover:bg-surface disabled:cursor-not-allowed disabled:opacity-60"
        disabled={pending}
        title="Kayıtlı ayarlarla yeniden üret (sürüm +1)"
        type="submit"
      >
        {pending ? (
          <Loader2 className="size-3.5 animate-spin" />
        ) : (
          <RefreshCw className="size-3.5" />
        )}
        Yeniden üret
      </button>
      {state.error ? (
        <span className="ml-2 text-xs font-medium text-red-700">
          {state.error}
        </span>
      ) : null}
    </form>
  );
}

function DeleteForm({ item }: { item: CatalogListItem }) {
  const router = useRouter();
  const [state, action, pending] = useActionState(
    deleteCatalogAction,
    {} as CatalogActionState
  );

  useEffect(() => {
    if (state.nonce) router.refresh();
  }, [state.nonce, router]);

  return (
    <form
      action={action}
      onSubmit={(event) => {
        if (
          !window.confirm(
            `"${item.title}" kataloğu ve PDF dosyası silinecek. Emin misiniz?`
          )
        ) {
          event.preventDefault();
        }
      }}
    >
      <input name="catalogId" type="hidden" value={item.id} />
      <button
        aria-label="Sil"
        className="cursor-pointer rounded-sm border border-line-strong p-1.5 text-ink-muted transition hover:border-red-300 hover:bg-red-50 hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-60"
        disabled={pending}
        title="Sil"
        type="submit"
      >
        <Trash2 className="size-3.5" />
      </button>
    </form>
  );
}

export function CatalogHistory({
  items,
  onEdit,
}: {
  items: CatalogListItem[];
  onEdit: (item: CatalogListItem) => void;
}) {
  if (items.length === 0) {
    return (
      <p className="rounded-2xl border border-dashed border-zinc-300 bg-white px-4 py-12 text-center text-sm text-zinc-500">
        Henüz katalog yok. &quot;Oluştur&quot; sekmesinden ilk kataloğunuzu
        hazırlayın.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      {items.map((item) => (
        <div
          className="rounded-2xl border border-zinc-200 bg-white p-4"
          key={item.id}
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm font-bold text-zinc-900">
                  {item.title}
                </p>
                <span
                  className={`rounded-full px-2 py-0.5 text-xs font-semibold ${STATUS_CLASSES[item.status]}`}
                >
                  {STATUS_LABELS[item.status]}
                  {item.status === "ready" ? ` · v${item.version}` : null}
                </span>
                <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-xs font-semibold text-zinc-500">
                  {formatSize(item.file_size)}
                </span>
                {item.access_policy === "token" ? (
                  <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-700">
                    Token korumalı
                  </span>
                ) : null}
              </div>
              <p className="mt-1 text-xs text-zinc-500">
                {item.scope_summary || "Kapsam bilgisi yok"} ·{" "}
                {formatDateTime(item.updated_at)}
              </p>
              {item.last_error ? (
                <p className="mt-1 text-xs font-medium text-red-700">
                  {item.last_error}
                </p>
              ) : null}
            </div>
            <div className="flex items-center gap-1.5">
              <button
                aria-label="Ayarları düzenle"
                className="cursor-pointer rounded-sm border border-line-strong p-1.5 text-ink-muted transition hover:border-ink/40 hover:text-ink"
                onClick={() => onEdit(item)}
                title="Ayarları düzenle"
                type="button"
              >
                <Pencil className="size-3.5" />
              </button>
              {item.status === "ready" ? (
                <RegenerateForm item={item} />
              ) : null}
              <DeleteForm item={item} />
            </div>
          </div>

          {item.status === "ready" ? (
            <div className="mt-3">
              <CatalogUrl url={`/uploads/catalogs/${item.uuid}.pdf`} />
            </div>
          ) : null}

          <div className="mt-3 border-t border-zinc-100 pt-3">
            <AccessPolicyForm item={item} />
          </div>
        </div>
      ))}
    </div>
  );
}
