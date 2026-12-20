import { SyncPricesButton } from "@/components/admin/sync-buttons";
import { LogoForm } from "@/components/admin/logo-form";
import { ProductAffixForm } from "@/components/admin/product-affix-form";
import { ProductListForm } from "@/components/admin/product-list-form";
import { CatalogForm } from "@/components/admin/catalog-form";
import { SiteFaviconForm } from "@/components/admin/site-favicon-form";
import { SiteIdentityForm } from "@/components/admin/site-identity-form";
import { readCatalogSettings } from "@/lib/catalog-settings";
import { GoogleTagForm } from "@/components/admin/google-tag-form";
import { MailSettingsForm } from "@/components/admin/mail-settings-form";
import { MailSignatureBannerForm } from "@/components/admin/mail-signature-banner-form";
import { QuoteContactForm } from "@/components/admin/quote-contact-form";
import { SettingsForm } from "@/components/admin/settings-form";
import { SearchPlaceholderForm } from "@/components/admin/search-placeholder-form";
import { VatRateForm } from "@/components/admin/vat-rate-form";
import { WhatsAppSettingsForm } from "@/components/admin/whatsapp-settings-form";
import { getGoogleTagIdSetting } from "@/lib/analytics";
import { db } from "@/lib/db";
import { getMailSettingsPublic } from "@/lib/mail";
import { getVatRate } from "@/lib/queries";
import { getPriceXmlUrl } from "@/lib/price-sync";
import { readQuoteContactSettings } from "@/lib/quote-contact";
import { getAdminSiteId } from "@/lib/site-request";
import {
  getSiteFavicon,
  getSiteIdentity,
  getSiteLogoWidths,
  getProductAffixSettings,
  getSiteSetting,
  getMailSignatureBannerUrl,
  readProductListSettings,
} from "@/lib/site-settings";
import { getSiteBaseUrl } from "@/lib/sites";
import { readSearchPlaceholderSettings } from "@/lib/search-placeholder-settings";
import { readWhatsAppSupport } from "@/lib/whatsapp-settings";
import { DEFAULT_PRODUCT_XML_URL } from "@/lib/xml";

export const instant = false;

export const metadata = {
  title: "Ayarlar",
};

export default async function AdminSettingsPage() {
  const siteId = await getAdminSiteId();
  const identity = getSiteIdentity(siteId);
  const priceXmlUrl = getPriceXmlUrl() ?? "";
  const logoUrl = getSiteSetting(siteId, "logo_url");
  const logoWidths = getSiteLogoWidths(siteId);
  const favicon = getSiteFavicon(siteId);
  const googleTag = getGoogleTagIdSetting(siteId);
  const vatRate = getVatRate();
  const mailSettings = getMailSettingsPublic(siteId);
  const signatureBanner = getMailSignatureBannerUrl(siteId);
  const signatureBannerAbsolute = signatureBanner
    ? `${getSiteBaseUrl(siteId)}${signatureBanner}`
    : null;
  const whatsapp = readWhatsAppSupport(siteId);
  const productAffix = getProductAffixSettings(siteId);
  const productList = readProductListSettings(siteId);
  const quoteContact = readQuoteContactSettings(siteId);
  const catalog = readCatalogSettings(siteId);
  const searchPlaceholder = readSearchPlaceholderSettings(siteId);
  const productXmlUrl =
    process.env.PRODUCT_XML_URL || DEFAULT_PRODUCT_XML_URL;
  const variantPrices = db
    .prepare(
      "SELECT COUNT(*) AS total, SUM(CASE WHEN price IS NOT NULL THEN 1 ELSE 0 END) AS priced FROM variants WHERE active = 1"
    )
    .get() as { total: number; priced: number | null };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-bold text-zinc-900">
          {identity.siteName} Ayarları
        </h2>
        <p className="text-sm text-zinc-500">
          Site kimliği, veri kaynakları ve fiyatlandırma ayarları
        </p>
      </div>

      <section className="rounded-2xl border border-zinc-200 bg-white p-5">
        <h3 className="text-base font-bold text-zinc-900">Site Kimliği</h3>
        <p className="mt-1 text-sm leading-6 text-zinc-500">
          Site adı, arama motoru başlığı ve açıklaması bu bölümden yönetilir.
          Renkler ve tema için soldaki &quot;Tema&quot; bölümünü kullanın.
        </p>
        <div className="mt-4">
          <SiteIdentityForm identity={identity} />
        </div>
      </section>

      <section className="rounded-2xl border border-zinc-200 bg-white p-5">
        <h3 className="text-base font-bold text-zinc-900">Site Logosu</h3>
        <p className="mt-1 text-sm leading-6 text-zinc-500">
          Yüklenen logo, sitede &quot;{identity.siteName}&quot; yazısının
          göründüğü header ve footer alanlarında gösterilir. Logo
          yüklenmediğinde yazı korunur. Header ve footer genişlikleri ayrı ayrı
          ayarlanabilir.
        </p>
        <div className="mt-4">
          <LogoForm
            footerWidth={logoWidths.footer}
            headerWidth={logoWidths.header}
            logoUrl={logoUrl}
          />
        </div>
      </section>

      <section className="rounded-2xl border border-zinc-200 bg-white p-5">
        <h3 className="text-base font-bold text-zinc-900">Site Favicon</h3>
        <p className="mt-1 text-sm leading-6 text-zinc-500">
          Tarayıcı sekmesinde, mobil ana ekranda ve paylaşım önizlemelerinde
          görünen site ikonunu yönetin. Her alan adı kendi favicon&apos;unu
          kullanır; yüklenmediğinde varsayılan ikon gösterilir.
        </p>
        <div className="mt-4">
          <SiteFaviconForm favicon={favicon} />
        </div>
      </section>

      <section className="rounded-2xl border border-zinc-200 bg-white p-5">
        <h3 className="text-base font-bold text-zinc-900">Üst Bar Katalog</h3>
        <p className="mt-1 text-sm leading-6 text-zinc-500">
          Header’ın en üst barında ortalanan katalog bağlantısını yönetin.
          Harici bir adres kullanabilir veya 150 MB’a kadar PDF yükleyebilirsiniz.
        </p>
        <div className="mt-4">
          <CatalogForm settings={catalog} />
        </div>
      </section>

      <section className="rounded-2xl border border-zinc-200 bg-white p-5">
        <h3 className="text-base font-bold text-zinc-900">Arama Kutusu</h3>
        <p className="mt-1 text-sm leading-6 text-zinc-500">
          Header&apos;daki arama kutusunun boş hâlinde görünen metni yönetin.
          Birden fazla metin girildiğinde bunlar sırayla harf harf yazılıp
          silinerek ziyaretçinin dikkati arama kutusuna çekilir. Ayarlar her
          alan adı için ayrı saklanır.
        </p>
        <div className="mt-4">
          <SearchPlaceholderForm settings={searchPlaceholder} />
        </div>
      </section>

      <section className="rounded-2xl border border-zinc-200 bg-white p-5">
        <h3 className="text-base font-bold text-zinc-900">
          WhatsApp Destek Hattı
        </h3>
        <p className="mt-1 text-sm leading-6 text-zinc-500">
          Sitenin sağ alt köşesinde görünen WhatsApp destek butonunu ve sohbet
          penceresini yönetin. Karşılama mesajı ile mesajların yönlendirileceği
          WhatsApp numarasını buradan değiştirebilirsiniz.
        </p>
        <div className="mt-4">
          <WhatsAppSettingsForm settings={whatsapp} />
        </div>
      </section>

      <section className="rounded-2xl border border-zinc-200 bg-white p-5">
        <h3 className="text-base font-bold text-zinc-900">İletişim Bilgileri</h3>
        <p className="mt-1 text-sm leading-6 text-zinc-500">
          Header&apos;daki telefon butonu, footer&apos;daki İletişim bölümü ve
          ürün detay sayfasındaki &quot;WhatsApp Teklif Al&quot;,
          &quot;Telefon&quot; ve &quot;Mail Teklif İste&quot; butonlarının
          yönlendirileceği iletişim kanallarını yönetin. WhatsApp butonu,
          yukarıdaki WhatsApp destek numarasını kullanır.
        </p>
        <div className="mt-4">
          <QuoteContactForm settings={quoteContact} />
        </div>
      </section>

      <section className="rounded-2xl border border-zinc-200 bg-white p-5">
        <h3 className="text-base font-bold text-zinc-900">
          Google Analytics / GTM
        </h3>
        <p className="mt-1 text-sm leading-6 text-zinc-500">
          Google Tag Manager veya Google Analytics 4 kimliğinizi girerek
          sitenin <code>&lt;head&gt;</code> bölümüne izleme kodunu ekleyin.
        </p>
        <div className="mt-4">
          <GoogleTagForm googleTagId={googleTag?.id ?? ""} />
        </div>
      </section>

      <section className="rounded-2xl border border-zinc-200 bg-white p-5">
        <h3 className="text-base font-bold text-zinc-900">
          Ürün Kodu Ön/Son Eki
        </h3>
        <p className="mt-1 text-sm leading-6 text-zinc-500">
          XML ve manuel ürünlerin temel kodu korunur; seçilen marka kodu
          mağazadaki ürün koduna ve ürün adının başına otomatik uygulanır.
          Diğer markaların ürün görünümü etkilenmez.
        </p>
        <div className="mt-4">
          <ProductAffixForm settings={productAffix} />
        </div>
      </section>

      <section className="rounded-2xl border border-zinc-200 bg-white p-5">
        <h3 className="text-base font-bold text-zinc-900">Ürün Listesi</h3>
        <p className="mt-1 text-sm leading-6 text-zinc-500">
          Mağazadaki ürün listelerinin sayfalama veya sonsuz kaydırma ile
          gösterilmesini ve bir seferde yüklenen ürün sayısını yönetin. Ayar
          her alan adı için ayrı saklanır.
        </p>
        <div className="mt-4">
          <ProductListForm settings={productList} />
        </div>
      </section>

      <section className="rounded-2xl border border-zinc-200 bg-white p-5">
        <h3 className="text-base font-bold text-zinc-900">
          Ürün / Kategori Kaynağı
        </h3>
        <p className="mt-1 text-sm leading-6 text-zinc-500">
          Ürün ve kategori verileri aşağıdaki XML adresinden çekilir. Adresi
          değiştirmek için sunucudaki <code>PRODUCT_XML_URL</code> ortam
          değişkenini güncelleyin.
        </p>
        <p className="mt-3 rounded-lg bg-zinc-50 px-3 py-2 text-sm font-medium text-zinc-700">
          {productXmlUrl}
        </p>
      </section>

      <section className="rounded-2xl border border-zinc-200 bg-white p-5">
        <h3 className="text-base font-bold text-zinc-900">Fiyat Kaynağı</h3>
        <p className="mt-1 text-sm leading-6 text-zinc-500">
          Fiyat XML/API adresi henüz sağlanmadı. Adres girildikten sonra fiyat
          güncelleme altyapısı (eşleme adaptörü) devreye alınacak.
        </p>
        <div className="mt-4">
          <SettingsForm priceXmlUrl={priceXmlUrl} />
        </div>
        <div className="mt-5 border-t border-zinc-100 pt-4">
          <SyncPricesButton />
          <p className="mt-2 text-xs text-zinc-500">
            Aktif {variantPrices.total} varyantın {variantPrices.priced ?? 0}
            &apos;inde fiyat tanımlı.
          </p>
        </div>
      </section>

      <section className="rounded-2xl border border-zinc-200 bg-white p-5">
        <h3 className="text-base font-bold text-zinc-900">KDV Oranı</h3>
        <p className="mt-1 text-sm leading-6 text-zinc-500">
          Sepette ara toplam, ürünlerin KDV hariç fiyatlarının toplamıdır.
          Burada seçilen oran ara toplama eklenerek KDV tutarı ve KDV dahil
          toplam hesaplanır.
        </p>
        <div className="mt-4">
          <VatRateForm vatRate={vatRate} />
        </div>
      </section>

      <section className="rounded-2xl border border-zinc-200 bg-white p-5">
        <h3 className="text-base font-bold text-zinc-900">Mail Ayarları</h3>
        <p className="mt-1 text-sm leading-6 text-zinc-500">
          Sipariş teklifi oluşturulduğunda sipariş formu, aşağıda tanımlanan
          alıcı adreslerine bu SMTP hesabından gönderilir.
        </p>
        <div className="mt-4">
          <MailSettingsForm settings={mailSettings} />
        </div>
      </section>

      <section className="rounded-2xl border border-zinc-200 bg-white p-5">
        <h3 className="text-base font-bold text-zinc-900">
          Mail İmza Bannerı
        </h3>
        <p className="mt-1 text-sm leading-6 text-zinc-500">
          Mail imzalarınızda kullanmak üzere bir banner görseli yükleyin.
          Yükleme sonrası banner adresini kopyalayıp mail istemcinizin
          (Outlook, Gmail vb.) imza ayarlarına ekleyebilirsiniz. Ayar her alan
          adı için ayrı saklanır.
        </p>
        <div className="mt-4">
          <MailSignatureBannerForm
            absoluteUrl={signatureBannerAbsolute}
            bannerUrl={signatureBanner}
          />
        </div>
      </section>
    </div>
  );
}
