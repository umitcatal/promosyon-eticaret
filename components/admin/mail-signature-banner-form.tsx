"use client";

import Image from "next/image";
import { useActionState, useState } from "react";
import {
  removeMailSignatureBannerAction,
  saveMailSignatureBannerAction,
  type AdminActionState,
} from "@/app/actions/admin";
import {
  inputClass,
  labelClass,
  primaryButtonClass,
  secondaryButtonClass,
} from "@/components/ui/styles";

const initialState: AdminActionState = {};

type MailSignatureBannerFormProps = {
  bannerUrl: string | null;
  absoluteUrl: string | null;
};

export function MailSignatureBannerForm({
  bannerUrl,
  absoluteUrl,
}: MailSignatureBannerFormProps) {
  const [state, action, pending] = useActionState(
    saveMailSignatureBannerAction,
    initialState
  );
  const [copied, setCopied] = useState(false);

  async function copyUrl() {
    if (!absoluteUrl) return;
    try {
      await navigator.clipboard.writeText(absoluteUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="space-y-4">
      {bannerUrl ? (
        <div className="flex h-32 w-fit max-w-full items-center justify-center overflow-hidden rounded-sm border border-line-strong bg-white px-4">
          <Image
            alt="Mail imza bannerı"
            className="max-h-28 w-auto max-w-full"
            height={112}
            src={bannerUrl}
            width={600}
          />
        </div>
      ) : (
        <p className="text-sm text-ink-muted">Henüz imza bannerı yüklenmedi.</p>
      )}

      {bannerUrl && absoluteUrl ? (
        <div className="space-y-2">
          <label className={labelClass} htmlFor="signature-banner-url">
            Banner adresi
          </label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              className={inputClass}
              id="signature-banner-url"
              readOnly
              value={absoluteUrl}
            />
            <button
              className={secondaryButtonClass}
              onClick={copyUrl}
              type="button"
            >
              {copied ? "Kopyalandı" : "Kopyala"}
            </button>
          </div>
          <p className="text-xs text-ink-muted">
            Mail imzanıza görseli eklerken bu tam adresi kullanın; göreli yol
            maillerde çalışmaz.
          </p>
        </div>
      ) : null}

      <form action={action} className="space-y-4">
        <div key={state.nonce ?? "signature-banner"}>
          <label className={labelClass} htmlFor="banner">
            Banner görseli
          </label>
          <input
            accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
            className={inputClass}
            id="banner"
            name="banner"
            type="file"
          />
          <p className="mt-1 text-xs text-ink-muted">
            JPEG, PNG, WEBP, GIF veya AVIF &bull; en fazla 5 MB &bull; önerilen:
            yatay format (600 piksel civarı genişlik)
          </p>
        </div>

        {state.error ? (
          <p className="text-sm font-medium text-red-600">{state.error}</p>
        ) : null}
        {state.ok && state.message ? (
          <p className="text-sm font-medium text-emerald-600">
            {state.message}
          </p>
        ) : null}

        <button className={primaryButtonClass} disabled={pending} type="submit">
          {pending ? "Yükleniyor..." : "Banner Yükle"}
        </button>
      </form>

      {bannerUrl ? (
        <form action={removeMailSignatureBannerAction}>
          <button className={secondaryButtonClass} type="submit">
            Bannerı Kaldır
          </button>
        </form>
      ) : null}
    </div>
  );
}
