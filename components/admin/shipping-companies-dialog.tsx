"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import {
  createShippingCompanyAction,
  deleteShippingCompanyAction,
  type ShippingCompanyActionState,
} from "@/app/actions/admin";
import { inputClass } from "@/components/ui/styles";
import type { ShippingCompanyRow } from "@/lib/orders";

const initialState: ShippingCompanyActionState = {};

export function ShippingCompaniesDialog({
  companies,
}: {
  companies: ShippingCompanyRow[];
}) {
  const [open, setOpen] = useState(false);
  const [session, setSession] = useState(0);

  return (
    <>
      <button
        className="rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-semibold text-zinc-700 transition hover:bg-zinc-50"
        onClick={() => {
          setSession((value) => value + 1);
          setOpen(true);
        }}
        type="button"
      >
        Kargo Firmaları
      </button>

      {open ? (
        <ShippingCompaniesSession
          companies={companies}
          key={session}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </>
  );
}

function ShippingCompaniesSession({
  companies,
  onClose,
}: {
  companies: ShippingCompanyRow[];
  onClose: () => void;
}) {
  const [state, formAction, pending] = useActionState(
    createShippingCompanyAction,
    initialState
  );
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    panelRef.current?.focus();

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }

    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-zinc-950/40 p-4 sm:items-center"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        aria-labelledby="shipping-companies-title"
        aria-modal="true"
        className="my-4 max-h-[90vh] w-full max-w-md overflow-y-auto rounded-xl border border-zinc-200 bg-zinc-50 p-5 shadow-xl"
        ref={panelRef}
        role="dialog"
        tabIndex={-1}
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h2
              className="text-base font-bold text-zinc-900"
              id="shipping-companies-title"
            >
              Kargo Firmaları
            </h2>
            <p className="mt-1 text-xs text-zinc-500">
              Siparişlerde dropdown&apos;da listelenen firmalar.
            </p>
          </div>
          <button
            aria-label="Kapat"
            className="rounded-md p-1 text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-900"
            onClick={onClose}
            type="button"
          >
            <X size={18} />
          </button>
        </div>

        <form action={formAction} className="flex items-end gap-2">
          <div className="min-w-0 flex-1">
            <label
              className="mb-1 block text-xs font-semibold uppercase tracking-wide text-zinc-500"
              htmlFor="shipping-company-name"
            >
              Yeni firma adı
            </label>
            <input
              className={inputClass}
              id="shipping-company-name"
              name="name"
              placeholder="Örn. Yurtiçi Kargo"
              required
            />
          </div>
          <button
            className="rounded-lg bg-orange-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-orange-700 disabled:cursor-not-allowed disabled:opacity-60"
            disabled={pending}
            type="submit"
          >
            {pending ? "Ekleniyor..." : "Ekle"}
          </button>
        </form>

        {state.error ? (
          <p className="mt-2 text-sm font-medium text-red-600">{state.error}</p>
        ) : null}
        {state.created ? (
          <p className="mt-2 text-sm font-medium text-green-700">
            “{state.created}” eklendi.
          </p>
        ) : null}

        <div className="mt-4 rounded-xl border border-zinc-200 bg-white">
          {companies.length === 0 ? (
            <p className="px-4 py-6 text-center text-sm text-zinc-500">
              Henüz kayıtlı kargo firması yok.
            </p>
          ) : (
            <ul className="divide-y divide-zinc-100">
              {companies.map((company) => (
                <li
                  className="flex items-center justify-between gap-3 px-4 py-2.5"
                  key={company.id}
                >
                  <span className="truncate text-sm font-medium text-zinc-800">
                    {company.name}
                  </span>
                  <form action={deleteShippingCompanyAction}>
                    <input
                      name="id"
                      type="hidden"
                      value={company.id}
                    />
                    <button
                      className="text-xs font-semibold text-zinc-400 transition hover:text-red-600"
                      type="submit"
                    >
                      Kaldır
                    </button>
                  </form>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
