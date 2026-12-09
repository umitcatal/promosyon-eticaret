"use client";

import { useActionState, useOptimistic, useState, useTransition } from "react";
import {
  deleteFooterMenuGroupAction,
  reorderFooterMenuGroupsAction,
  saveFooterMenuGroupAction,
} from "@/app/actions/content";
import type { AdminActionState } from "@/app/actions/admin";
import { inputClass, labelClass } from "@/components/ui/styles";
import { ChevronIcon, MenuManager } from "@/components/admin/menu-manager";
import type { MenuManagerItem, MenuPageOption } from "@/components/admin/menu-manager";

export type FooterMenuGroupData = {
  id: number;
  title: string;
  items: MenuManagerItem[];
};

type OptimisticAction =
  | { type: "reorder"; ids: number[] }
  | { type: "rename"; id: number; title: string };

function reduceGroups(
  state: FooterMenuGroupData[],
  action: OptimisticAction
): FooterMenuGroupData[] {
  if (action.type === "rename") {
    return state.map((group) =>
      group.id === action.id ? { ...group, title: action.title } : group
    );
  }

  const byId = new Map(state.map((group) => [group.id, group]));
  const ordered = action.ids
    .map((id) => byId.get(id))
    .filter((group): group is FooterMenuGroupData => Boolean(group));
  return ordered;
}

function NewGroupForm() {
  const [state, formAction, pending] = useActionState(
    saveFooterMenuGroupAction,
    {} as AdminActionState
  );

  return (
    <form
      action={formAction}
      className="flex flex-wrap items-end gap-3 rounded-2xl border border-dashed border-zinc-300 bg-white p-5"
    >
      <div className="min-w-56 flex-1">
        <label className={labelClass} htmlFor="footer-group-title">
          Sütun başlığı *
        </label>
        <input
          className={inputClass}
          id="footer-group-title"
          name="title"
          placeholder="Örn. Kurumsal, Yasal, Hızlı Erişim"
          required
        />
      </div>
      <button
        className="rounded-lg bg-orange-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-orange-700 disabled:cursor-not-allowed disabled:opacity-60"
        disabled={pending}
        type="submit"
      >
        {pending ? "Kaydediliyor..." : "Başlık Ekle"}
      </button>
      {state.error ? (
        <p className="w-full text-sm font-medium text-red-600">{state.error}</p>
      ) : null}
      {state.ok && state.message ? (
        <p className="w-full text-sm font-medium text-emerald-600">
          {state.message}
        </p>
      ) : null}
    </form>
  );
}

function EditGroupTitleForm({ group }: { group: FooterMenuGroupData }) {
  const [state, formAction, pending] = useActionState(
    saveFooterMenuGroupAction,
    {} as AdminActionState
  );

  return (
    <form action={formAction} className="mt-3 flex flex-wrap items-center gap-2">
      <input name="groupId" type="hidden" value={group.id} />
      <input
        aria-label="Başlık"
        className={`${inputClass} max-w-xs`}
        defaultValue={group.title}
        name="title"
        required
      />
      <button
        className="rounded-lg bg-zinc-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-zinc-700 disabled:cursor-not-allowed disabled:opacity-60"
        disabled={pending}
        type="submit"
      >
        {pending ? "Kaydediliyor..." : "Kaydet"}
      </button>
      {state.error ? (
        <p className="text-sm font-medium text-red-600">{state.error}</p>
      ) : null}
    </form>
  );
}

export function FooterMenuManager({
  groups,
  pages,
}: {
  groups: FooterMenuGroupData[];
  pages: MenuPageOption[];
}) {
  const [optimisticGroups, applyOptimistic] = useOptimistic(
    groups,
    reduceGroups
  );
  const [isPending, startTransition] = useTransition();
  const [editingId, setEditingId] = useState<number | null>(null);

  function move(groupId: number, direction: -1 | 1) {
    const ids = optimisticGroups.map((group) => group.id);
    const index = ids.indexOf(groupId);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= ids.length) return;
    [ids[index], ids[target]] = [ids[target], ids[index]];
    startTransition(async () => {
      applyOptimistic({ type: "reorder", ids });
      await reorderFooterMenuGroupsAction(ids);
    });
  }

  return (
    <div className="space-y-6">
      <NewGroupForm />

      <p className="text-xs text-zinc-500">
        Her başlık footer&apos;da ayrı bir sütun olarak gösterilir. En az bir
        öğesi olan başlıklar sitede görünür; başlıklar eklenince footer&apos;daki
        sabit &quot;Menü&quot; sütunu yerine bu başlıklar listelenir.
      </p>

      {optimisticGroups.map((group, index) => (
        <div
          className="space-y-4 rounded-2xl border border-zinc-200 bg-zinc-50 p-4"
          key={group.id}
        >
          <div className="flex flex-wrap items-center gap-3">
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold text-zinc-900">
                {group.title}
              </p>
              <p className="text-xs text-zinc-500">
                {group.items.length} öğe • Footer&apos;da sütun başlığı olarak
                görünür
              </p>
            </div>

            <div className="flex items-center gap-1">
              <button
                aria-label="Yukarı taşı"
                className="rounded-lg p-1.5 text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-900 disabled:cursor-not-allowed disabled:opacity-40"
                disabled={index === 0 || isPending}
                onClick={() => move(group.id, -1)}
                type="button"
              >
                <ChevronIcon direction="up" />
              </button>
              <button
                aria-label="Aşağı taşı"
                className="rounded-lg p-1.5 text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-900 disabled:cursor-not-allowed disabled:opacity-40"
                disabled={index === optimisticGroups.length - 1 || isPending}
                onClick={() => move(group.id, 1)}
                type="button"
              >
                <ChevronIcon direction="down" />
              </button>
            </div>

            <button
              className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm font-semibold text-zinc-700 transition hover:bg-zinc-50"
              onClick={() =>
                setEditingId((current) =>
                  current === group.id ? null : group.id
                )
              }
              type="button"
            >
              {editingId === group.id ? "Kapat" : "Başlığı Düzenle"}
            </button>

            <form
              action={deleteFooterMenuGroupAction}
              onSubmit={(event) => {
                if (
                  !window.confirm(
                    "Bu başlık ve altındaki tüm menü öğeleri silinsin mi?"
                  )
                ) {
                  event.preventDefault();
                }
              }}
            >
              <input name="groupId" type="hidden" value={group.id} />
              <button
                className="rounded-lg border border-red-200 bg-white px-3 py-1.5 text-sm font-semibold text-red-600 transition hover:bg-red-50"
                type="submit"
              >
                Sil
              </button>
            </form>
          </div>

          {editingId === group.id ? <EditGroupTitleForm group={group} /> : null}

          <div className="rounded-xl bg-white">
            <MenuManager
              emptyText="Bu başlık altında henüz öğe yok. Yukarıdaki formla sayfa veya bağlantı ekleyin; en az bir öğe olan başlıklar footer'da görünür."
              groupId={group.id}
              items={group.items}
              pages={pages}
            />
          </div>
        </div>
      ))}

      {optimisticGroups.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-zinc-300 bg-white p-8 text-center text-sm text-zinc-500">
          Henüz footer başlığı yok. Yukarıdaki formdan bir başlık ekleyin, sonra
          altına sayfa ve bağlantı seçin. Başlık eklenene kadar footer mevcut
          görünümünü korur.
        </p>
      ) : null}
    </div>
  );
}
