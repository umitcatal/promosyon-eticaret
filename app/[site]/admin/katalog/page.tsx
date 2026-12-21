import { CatalogManager } from "@/components/admin/catalog-manager";
import {
  fetchCatalogProductOptions,
} from "@/lib/catalog-products";
import { listCatalogs } from "@/lib/catalog-store";
import { fetchAdminCategoryOptions } from "@/lib/queries";
import { readSiteContact } from "@/lib/quote-contact";
import { getSiteIdentity } from "@/lib/site-settings";
import { getSiteBaseUrl } from "@/lib/sites";
import { getAdminSiteId } from "@/lib/site-request";

export const instant = false;

export const metadata = {
  title: "Katalog Oluşturucu",
};

export default async function AdminCatalogPage() {
  const siteId = await getAdminSiteId();
  const identity = getSiteIdentity(siteId);
  const contact = readSiteContact(siteId);
  const website = getSiteBaseUrl(siteId);
  const categories = fetchAdminCategoryOptions();
  const productOptions = fetchCatalogProductOptions(siteId);
  const catalogs = listCatalogs(siteId);

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-bold text-zinc-900">Katalog Oluşturucu</h2>
        <p className="text-sm text-zinc-500">
          Ürün kataloğundan müşteriye gönderilebilir PDF kataloglar hazırlayın;
          kapak, içindekiler, şeritler ve erişim kontrolüyle.
        </p>
      </div>

      <CatalogManager
        categories={categories}
        catalogs={catalogs}
        productOptions={productOptions}
        site={{
          siteName: identity.siteName,
          logoUrl: identity.logoUrl,
          website,
          email: contact.email,
          phone: contact.phoneDisplay ?? contact.landlineDisplay,
        }}
      />
    </div>
  );
}
