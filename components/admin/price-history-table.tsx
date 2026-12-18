import { formatDateTime, formatPrice } from "@/lib/format";
import type { PriceHistoryRow } from "@/lib/discounts";

const ACTION_LABELS: Record<string, string> = {
  discount_apply: "İndirim uygulandı",
  discount_update: "İndirim güncellendi",
  discount_remove: "İndirim kaldırıldı",
  profit_apply: "Kâr eklendi",
  profit_update: "Kâr güncellendi",
  profit_remove: "Kâr kaldırıldı",
  xml_sync: "XML senkron",
  manual_edit: "Manuel düzenleme",
};

export function PriceHistoryTable({ rows }: { rows: PriceHistoryRow[] }) {
  if (rows.length === 0) {
    return (
      <p className="rounded-lg border border-dashed border-zinc-300 bg-zinc-50 px-4 py-8 text-center text-sm text-zinc-500">
        Henüz fiyat değişikliği kaydı yok.
      </p>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] text-left text-sm">
        <thead>
          <tr className="border-b border-zinc-200 text-xs uppercase tracking-wider text-zinc-500">
            <th className="px-3 py-2 font-semibold">Tarih</th>
            <th className="px-3 py-2 font-semibold">Ürün</th>
            <th className="px-3 py-2 font-semibold">Varyant</th>
            <th className="px-3 py-2 font-semibold">Eski Fiyat</th>
            <th className="px-3 py-2 font-semibold">Yeni Fiyat</th>
            <th className="px-3 py-2 font-semibold">İşlem</th>
            <th className="px-3 py-2 font-semibold">Oran</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              className="border-b border-zinc-100 last:border-b-0"
              key={row.id}
            >
              <td className="px-3 py-2 whitespace-nowrap text-zinc-600">
                {formatDateTime(row.created_at)}
              </td>
              <td className="max-w-56 px-3 py-2">
                <p className="truncate font-medium text-zinc-900">
                  {row.product_name}
                </p>
                {row.product_code ? (
                  <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-400">
                    {row.product_code}
                  </p>
                ) : null}
              </td>
              <td className="px-3 py-2 text-zinc-600">
                {row.variant_name ?? "—"}
              </td>
              <td className="px-3 py-2 whitespace-nowrap text-zinc-500 line-through decoration-zinc-300">
                {formatPrice(row.old_price) ?? "—"}
              </td>
              <td className="px-3 py-2 font-medium whitespace-nowrap text-zinc-900">
                {formatPrice(row.new_price) ?? "—"}
              </td>
              <td className="px-3 py-2 whitespace-nowrap text-zinc-600">
                {ACTION_LABELS[row.action] ?? row.action}
              </td>
              <td className="px-3 py-2 whitespace-nowrap text-zinc-600">
                {row.percent !== null ? `%${row.percent}` : "—"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
