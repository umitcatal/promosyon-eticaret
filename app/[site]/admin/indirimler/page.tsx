import { DiscountRulesManager } from "@/components/admin/discount-rules-manager";
import { PriceHistoryTable } from "@/components/admin/price-history-table";
import { ProfitRulesManager } from "@/components/admin/profit-rules-manager";
import {
  fetchDiscountRules,
  fetchProfitRules,
  fetchRecentPriceHistory,
} from "@/lib/discounts";
import { fetchAdminCategoryOptions } from "@/lib/queries";
import { getAdminSiteId } from "@/lib/site-request";

export const instant = false;

export const metadata = {
  title: "İndirimler & Kâr",
};

export default async function AdminDiscountsPage() {
  await getAdminSiteId();
  const rules = fetchDiscountRules();
  const profitRules = fetchProfitRules();
  const categories = fetchAdminCategoryOptions();
  const history = fetchRecentPriceHistory(50);

  return (
    <div className="space-y-10">
      <section className="space-y-6">
        <div>
          <h2 className="text-lg font-bold text-zinc-900">İndirim Kuralları</h2>
          <p className="text-sm text-zinc-500">
            {rules.length} kural • İndirimler iki sitede ortak uygulanır; kural
            silindiğinde kapsamındaki ürünler eski fiyatlarına döner.
          </p>
        </div>
        <DiscountRulesManager categories={categories} rules={rules} />
      </section>

      <section className="space-y-6">
        <div>
          <h2 className="text-lg font-bold text-zinc-900">Kâr Kuralları</h2>
          <p className="text-sm text-zinc-500">
            {profitRules.length} kural • Kâr, seçilen kategorideki ürünlerin
            kaynak fiyatına oransal olarak eklenir; iki sitede ortak
            uygulanır ve XML güncellemelerinde korunur.
          </p>
        </div>
        <ProfitRulesManager categories={categories} rules={profitRules} />
      </section>

      <section className="space-y-6">
        <div>
          <h2 className="text-lg font-bold text-zinc-900">Fiyat Geçmişi</h2>
          <p className="text-sm text-zinc-500">
            Son {history.length} fiyat değişikliği
          </p>
        </div>
        <div className="rounded-2xl border border-zinc-200 bg-white p-5">
          <PriceHistoryTable rows={history} />
        </div>
      </section>
    </div>
  );
}
