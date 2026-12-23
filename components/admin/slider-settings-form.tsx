"use client";

import { useActionState } from "react";
import {
  saveSliderSettingsAction,
  type AdminActionState,
} from "@/app/actions/admin";
import { inputClass, labelClass } from "@/components/ui/styles";
import {
  SLIDER_SPEED_OPTIONS,
  SLIDER_TRANSITION_OPTIONS,
} from "@/lib/slider-effects";
import type { SliderSettings } from "@/lib/types";

const initialState: AdminActionState = {};

export function SliderSettingsForm({
  settings,
}: {
  settings: SliderSettings;
}) {
  const [state, action, pending] = useActionState(
    saveSliderSettingsAction,
    initialState
  );

  return (
    <form
      action={action}
      className="space-y-4 rounded-2xl border border-zinc-200 bg-white p-5"
    >
      <div>
        <p className="text-sm font-bold text-zinc-800">Geçiş ve Hız</p>
        <p className="mt-1 text-xs text-zinc-500">
          Slaytlar arasındaki geçiş tüm slider için geçerlidir; görsel
          efektleri her slaytın düzenleme alanından seçilir.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className={labelClass} htmlFor="slider-transition">
            Geçiş efekti
          </label>
          <select
            className={inputClass}
            defaultValue={settings.transition}
            id="slider-transition"
            name="transition"
          >
            {SLIDER_TRANSITION_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <p className="mt-1 text-xs text-zinc-400">
            {
              SLIDER_TRANSITION_OPTIONS.find(
                (option) => option.value === settings.transition
              )?.description
            }
          </p>
        </div>
        <div>
          <label className={labelClass} htmlFor="slider-speed">
            Hız
          </label>
          <select
            className={inputClass}
            defaultValue={settings.speed}
            id="slider-speed"
            name="speed"
          >
            {SLIDER_SPEED_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <p className="mt-1 text-xs text-zinc-400">
            Slaytların ekranda kalma süresini ve geçiş hızını belirler.
          </p>
        </div>
      </div>

      {state.error ? (
        <p className="text-sm font-medium text-red-600">{state.error}</p>
      ) : null}
      {state.ok && state.message ? (
        <p className="text-sm font-medium text-emerald-600">{state.message}</p>
      ) : null}

      <button
        className="rounded-lg bg-zinc-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-zinc-700 disabled:cursor-not-allowed disabled:opacity-60"
        disabled={pending}
        type="submit"
      >
        {pending ? "Kaydediliyor..." : "Kaydet"}
      </button>
    </form>
  );
}
