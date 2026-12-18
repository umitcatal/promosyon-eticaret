import { MinQuantityRulesManager } from "@/components/admin/min-quantity-rules-manager";
import { fetchAdminMinQuantityRules } from "@/lib/min-quantities";
import { fetchAdminCategoryOptions, fetchAdminProductOptions } from "@/lib/queries";
import { getAdminSiteId } from "@/lib/site-request";

export const instant = false;

export const metadata = {
  title: "Min. Sipariş Adetleri",
};

export default async function AdminMinQuantitiesPage() {
  await getAdminSiteId();
  const rules = fetchAdminMinQuantityRules();
  const categories = fetchAdminCategoryOptions();
  const products = fetchAdminProductOptions();

  return (
    <div className="space-y-10">
      <section className="space-y-6">
        <div>
          <h2 className="text-lg font-bold text-zinc-900">
            Min. Sipariş Adeti Kuralları
          </h2>
          <p className="text-sm text-zinc-500">
            {rules.length} kural • Kurallar iki sitede ortak uygulanır; kuralı
            geçerli ürünlerde sepete ekleme ve teklif sürecinde minimum adet
            otomatik seçilir.
          </p>
        </div>
        <MinQuantityRulesManager
          categories={categories}
          products={products}
          rules={rules}
        />
      </section>
    </div>
  );
}
