import Link from "next/link";
import type { ReactNode } from "react";
import { getGoogleTagIdSetting } from "@/lib/analytics";
import { db } from "@/lib/db";
import { siteVisibleWhere } from "@/lib/product-visibility";
import { readSiteContact } from "@/lib/quote-contact";
import { getAdminSiteId } from "@/lib/site-request";
import {
  FAVICON_KEY,
  LOGO_URL_KEY,
  OG_IMAGE_KEY,
  SEO_DESCRIPTION_KEY,
  SEO_TITLE_KEY,
  SITE_NAME_KEY,
  getSiteSetting,
} from "@/lib/site-settings";
import { getSiteIds } from "@/lib/sites";
import { WHATSAPP_NUMBER_SETTING_KEY } from "@/lib/whatsapp";

export const instant = false;

export const metadata = {
  title: "Hazırlık Kontrolü",
};

type Check = {
  label: string;
  ok: boolean;
  detail: string;
  href?: string;
};

function countRows(sql: string, ...params: unknown[]): number {
  const row = db.prepare(sql).get(...params) as { total: number };
  return row.total;
}

function envHasSite(raw: string | undefined, siteId: number): boolean {
  return new RegExp(`(^|,)\\s*${siteId}\\s*[:=]`).test(raw ?? "");
}

function CheckList({ checks }: { checks: Check[] }) {
  return (
    <ul className="divide-y divide-zinc-100">
      {checks.map((check) => (
        <li
          className="flex flex-wrap items-start justify-between gap-2 py-2.5"
          key={check.label}
        >
          <div className="min-w-0">
            <p className="text-sm font-medium text-zinc-800">{check.label}</p>
            <p className="mt-0.5 text-xs text-zinc-500">{check.detail}</p>
          </div>
          <div className="flex items-center gap-3">
            {check.href ? (
              <Link
                className="text-xs font-semibold text-orange-600 transition hover:text-orange-700"
                href={check.href}
              >
                Düzenle
              </Link>
            ) : null}
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                check.ok
                  ? "bg-emerald-100 text-emerald-700"
                  : "bg-amber-100 text-amber-700"
              }`}
            >
              {check.ok ? "Tamam" : "Eksik"}
            </span>
          </div>
        </li>
      ))}
    </ul>
  );
}

function Section({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-zinc-200 bg-white p-5">
      <h2 className="text-sm font-bold text-zinc-900">{title}</h2>
      <p className="mt-1 text-xs text-zinc-500">{description}</p>
      <div className="mt-3">{children}</div>
    </section>
  );
}

export default async function AdminReadinessPage() {
  const siteId = await getAdminSiteId();
  const contact = readSiteContact(siteId);
  const googleTag = getGoogleTagIdSetting(siteId);
  const otherSiteCount = getSiteIds().filter((id) => id !== siteId).length;

  const identityChecks: Check[] = [
    {
      label: "Site adı",
      ok: Boolean(getSiteSetting(siteId, SITE_NAME_KEY)?.trim()),
      detail: "Google Ads ve arama sonuçlarında görünen marka adı.",
      href: "/admin/ayarlar",
    },
    {
      label: "Logo",
      ok: Boolean(getSiteSetting(siteId, LOGO_URL_KEY)?.trim()),
      detail: "Diğer siteyle aynı logo kullanılıyorsa marka ayrımı zayıflar.",
      href: "/admin/ayarlar",
    },
    {
      label: "Favicon",
      ok: Boolean(getSiteSetting(siteId, FAVICON_KEY)?.trim()),
      detail: "Tarayıcı sekmesi ve yer imi görseli.",
      href: "/admin/ayarlar",
    },
    {
      label: "Sosyal paylaşım görseli (OG)",
      ok: Boolean(getSiteSetting(siteId, OG_IMAGE_KEY)?.trim()),
      detail: "Paylaşımlarda görünen 1200x630 görsel.",
      href: "/admin/ayarlar",
    },
    {
      label: "SEO başlığı",
      ok: Boolean(getSiteSetting(siteId, SEO_TITLE_KEY)?.trim()),
      detail: "Ana sayfa başlığının sitede özelleştirilmiş olması.",
      href: "/admin/ayarlar",
    },
    {
      label: "SEO açıklaması",
      ok: Boolean(getSiteSetting(siteId, SEO_DESCRIPTION_KEY)?.trim()),
      detail: "İki sitede aynı açıklama kopya içerik sinyali üretir.",
      href: "/admin/ayarlar",
    },
    {
      label: "Telefon ve e-posta",
      ok: Boolean(contact.phone && contact.email),
      detail: "İletişim bilgileri markaya göre farklı olmalı.",
      href: "/admin/ayarlar",
    },
    {
      label: "Adres",
      ok: Boolean(contact.address),
      detail: "Kurumsal kimlik ve yerel SEO için adres bilgisi.",
      href: "/admin/ayarlar",
    },
    {
      label: "WhatsApp numarası",
      ok: Boolean(getSiteSetting(siteId, WHATSAPP_NUMBER_SETTING_KEY)?.trim()),
      detail: "Sitede görünen WhatsApp hattı.",
      href: "/admin/ayarlar",
    },
    {
      label: "Google etiketi",
      ok: Boolean(googleTag),
      detail: "Her site kendi Ads/GA4 etiketini kullanmalı.",
      href: "/admin/ayarlar",
    },
  ];

  const identicalPages = countRows(
    `SELECT COUNT(*) AS total FROM pages a
     JOIN pages b ON b.slug = a.slug AND b.site_id != a.site_id
     WHERE a.site_id = ? AND a.active = 1 AND b.active = 1
       AND a.title = b.title AND a.content = b.content
       AND COALESCE(a.meta_title, '') = COALESCE(b.meta_title, '')
       AND COALESCE(a.meta_description, '') = COALESCE(b.meta_description, '')`,
    siteId
  );
  const identicalCollections = countRows(
    `SELECT COUNT(*) AS total FROM collections a
     JOIN collections b ON b.slug = a.slug AND b.site_id != a.site_id
     WHERE a.site_id = ? AND a.name = b.name
       AND COALESCE(a.description, '') = COALESCE(b.description, '')
       AND COALESCE(a.meta_title, '') = COALESCE(b.meta_title, '')
       AND COALESCE(a.meta_description, '') = COALESCE(b.meta_description, '')`,
    siteId
  );
  const identicalSlides = countRows(
    `SELECT COUNT(*) AS total FROM slider a
     JOIN slider b ON b.image_url = a.image_url AND b.site_id != a.site_id
     WHERE a.site_id = ? AND a.active = 1`,
    siteId
  );

  const categoryOverrides = countRows(
    "SELECT COUNT(*) AS total FROM category_site_content WHERE site_id = ?",
    siteId
  );
  const productDescriptionOverrides = countRows(
    "SELECT COUNT(*) AS total FROM product_site_descriptions WHERE site_id = ?",
    siteId
  );
  const productSeoOverrides = countRows(
    "SELECT COUNT(*) AS total FROM product_site_seo WHERE site_id = ?",
    siteId
  );
  const visibilityOverrides = countRows(
    "SELECT COUNT(*) AS total FROM product_site_visibility WHERE site_id = ?",
    siteId
  );

  const emptyCategories = countRows(
    `SELECT COUNT(*) AS total FROM categories c
     WHERE c.active = 1 AND NOT EXISTS (
       SELECT 1 FROM products p
       WHERE p.category_id = c.id AND p.active = 1
         AND ${siteVisibleWhere(siteId, "p")}
     )`
  );

  const hasOtherSites = otherSiteCount > 0;

  const differentiationChecks: Check[] = [
    {
      label: "Sayfa metinleri",
      ok: !hasOtherSites || identicalPages === 0,
      detail:
        identicalPages === 0
          ? "Diğer siteyle birebir aynı sayfa yok."
          : `${identicalPages} sayfa diğer siteyle birebir aynı.`,
      href: "/admin/sayfalar",
    },
    {
      label: "Koleksiyon metinleri",
      ok: !hasOtherSites || identicalCollections === 0,
      detail:
        identicalCollections === 0
          ? "Koleksiyon adı/açıklaması özgün görünüyor."
          : `${identicalCollections} koleksiyon diğer siteyle aynı.`,
      href: "/admin/koleksiyonlar",
    },
    {
      label: "Slider görselleri",
      ok: !hasOtherSites || identicalSlides === 0,
      detail:
        identicalSlides === 0
          ? "Slider görselleri diğer siteden farklı."
          : `${identicalSlides} slider görseli iki sitede ortak.`,
      href: "/admin/slider",
    },
    {
      label: "Kategori site içeriği",
      ok: categoryOverrides > 0 || emptyCategories === 0,
      detail:
        categoryOverrides > 0
          ? `${categoryOverrides} kategoride siteye özel içerik var.`
          : "Henüz siteye özel kategori içeriği eklenmemiş.",
      href: "/admin/kategoriler",
    },
    {
      label: "Ürün site içeriği",
      ok: productDescriptionOverrides > 0 || productSeoOverrides > 0,
      detail: `${productDescriptionOverrides} ürün açıklaması, ${productSeoOverrides} ürün SEO metni siteye özel.`,
      href: "/admin/urunler",
    },
    {
      label: "Ürün görünürlüğü",
      ok: visibilityOverrides > 0 || !hasOtherSites,
      detail:
        visibilityOverrides > 0
          ? `${visibilityOverrides} üründe site bazlı gizleme/öne çıkarma var.`
          : "Ürün görünürlüğü henüz site bazlı ayrıştırılmamış.",
      href: "/admin/urunler",
    },
  ];

  const technicalChecks: Check[] = [
    {
      label: "SITE_URLS tanımı",
      ok: envHasSite(process.env.SITE_URLS, siteId),
      detail: "Canonical ve sitemap için sitenin mutlak adresi tanımlı olmalı.",
    },
    {
      label: "SITE_HOSTS tanımı",
      ok: envHasSite(process.env.SITE_HOSTS, siteId),
      detail: "Alan adı tanımlı değilse istek varsayılan siteye düşer.",
    },
    {
      label: "Güvenlik başlıkları",
      ok: true,
      detail:
        "HSTS, CSP (Report-Only), Referrer ve Permissions-Policy next.config üzerinde etkin.",
    },
    {
      label: "Ürün bulunan kategoriler",
      ok: emptyCategories === 0,
      detail:
        emptyCategories === 0
          ? "Tüm aktif kategorilerde bu sitede görünür ürün var."
          : `${emptyCategories} aktif kategoride bu sitede görünür ürün yok; sitemap'e eklenmez.`,
      href: "/admin/kategoriler",
    },
  ];

  const manualSteps = [
    "Site 2 kimlik alanlarını (ad, logo, favicon, OG görseli, iletişim) tamamlayın.",
    "Sayfa metinlerini her site için ayrı yazın; aynı metni kopyalamayın.",
    "Slider görsellerini markaya özgü hazırlayın.",
    "Ana sayfa SEO metnini site 2 için yeniden yazın.",
    "Koleksiyonlarda siteye özel ad ve açıklama kullanın.",
    "Search Console'da iki ayrı property açın ve iki sitemap'i ayrı gönderin.",
    "Google Ads'te her domaini ayrı doğrulayın; dönüşüm etiketlerini site bazlı ayırın.",
    "Ads reddi 'compromised/circumventing' ise güvenlik denetimini tamamlayıp itiraz edin.",
  ];

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-bold text-zinc-900">Hazırlık Kontrolü</h2>
        <p className="text-sm text-zinc-500">
          Bu sayfa yalnızca okuma yapar; Google Ads ve arama sonuçlarında iki
          sitenin ayrı görünmesi için kalan eksikleri listeler.
        </p>
      </div>

      <Section
        description="Marka kimliği alanları site bazında dolu olmalı."
        title="Marka kimliği"
      >
        <CheckList checks={identityChecks} />
      </Section>

      <Section
        description="İçerik kopyası, iki siteyi Ads gözünde aynı varlık yapar."
        title="İçerik farklılaştırma"
      >
        <CheckList checks={differentiationChecks} />
      </Section>

      <Section
        description="Domain izolasyonu ve teknik SEO sinyalleri."
        title="Teknik"
      >
        <CheckList checks={technicalChecks} />
      </Section>

      <Section
        description="Otomatik kontrol edilemeyen, elle tamamlanacak adımlar."
        title="Manuel kontrol listesi"
      >
        <ol className="list-decimal space-y-1.5 pl-5 text-sm text-zinc-700">
          {manualSteps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
      </Section>
    </div>
  );
}
