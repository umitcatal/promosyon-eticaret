"use client";

import { useEffect, useRef, useState, useActionState } from "react";
import {
  updateProductAction,
  type AdminActionState,
} from "@/app/actions/admin";
import { deleteProductImageAction } from "@/app/actions/products";
import { CategorySelect } from "@/components/admin/category-select";
import {
  VariantEditor,
  type VariantDraft,
} from "@/components/admin/variant-editor";
import { inputClass, labelClass } from "@/components/ui/styles";
import { formatPrice } from "@/lib/format";
import { dedupeImages, isProductImageUrl } from "@/lib/image-urls";
import type { CategoryOption } from "@/lib/types";

const initialState: AdminActionState = {};

type VariantInput = {
  id: number;
  name: string;
  price: number | null;
  netPrice: number | null;
  discount: number | null;
  stock: number | null;
  is_hidden: number;
  active: number;
  images: string[];
};

type ProductInput = {
  id: number;
  name: string;
  code: string;
  slug: string;
  source: string;
  descriptionText: string;
  tags: string | null;
  category_id: number | null;
  categoryName: string | null;
  is_featured: number;
  is_hidden: number;
  site_is_featured: number | null;
  site_is_hidden: number | null;
  meta_title: string | null;
  meta_description: string | null;
  images: string[];
  primaryImage: string | null;
  catalogNote: string;
};

export function ProductEditForm({
  product,
  variants,
  categories,
}: {
  product: ProductInput;
  variants: VariantInput[];
  categories: CategoryOption[];
}) {
  const [state, action, pending] = useActionState(
    updateProductAction,
    initialState
  );
  const pendingUploads = useRef(new Set<string>());
  const [uploading, setUploading] = useState(0);
  const lastNonce = useRef<string | undefined>(undefined);

  useEffect(() => {
    if (!state.nonce || state.nonce === lastNonce.current) return;
    lastNonce.current = state.nonce;
    const urls = [...pendingUploads.current];
    pendingUploads.current.clear();
    for (const url of urls) void deleteProductImageAction(url);
  }, [state]);

  useEffect(() => {
    const uploads = pendingUploads.current;
    return () => {
      const urls = [...uploads];
      uploads.clear();
      for (const url of urls) void deleteProductImageAction(url);
    };
  }, []);

  if (product.source === "manual") {
    return (
      <ManualProductFields
        action={action}
        categories={categories}
        key={state.nonce ?? `product-${product.id}`}
        onUploaded={(url) => pendingUploads.current.add(url)}
        onUploadingChange={setUploading}
        pending={pending}
        product={product}
        state={state}
        uploading={uploading}
        variants={variants}
      />
    );
  }

  return (
    <XmlProductForm
      action={action}
      pending={pending}
      product={product}
      state={state}
      variants={variants}
    />
  );
}

function SiteVisibilityFields({ product }: { product: ProductInput }) {
  return (
    <div className="rounded-xl border border-orange-200 bg-orange-50/40 p-3">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-orange-700">
        Bu site için görünürlük
      </p>
      <div className="mt-2 flex flex-wrap gap-4">
        <div className="min-w-44">
          <label
            className={labelClass}
            htmlFor={`site-featured-${product.id}`}
          >
            Öne çıkan
          </label>
          <select
            className={inputClass}
            defaultValue={
              product.site_is_featured === null
                ? ""
                : product.site_is_featured === 1
                  ? "on"
                  : "off"
            }
            id={`site-featured-${product.id}`}
            name="siteFeatured"
          >
            <option value="">
              Varsayılan ({product.is_featured === 1 ? "açık" : "kapalı"})
            </option>
            <option value="on">Açık</option>
            <option value="off">Kapalı</option>
          </select>
        </div>
        <div className="min-w-44">
          <label className={labelClass} htmlFor={`site-hidden-${product.id}`}>
            Gizlilik
          </label>
          <select
            className={inputClass}
            defaultValue={
              product.site_is_hidden === null
                ? ""
                : product.site_is_hidden === 1
                  ? "on"
                  : "off"
            }
            id={`site-hidden-${product.id}`}
            name="siteHidden"
          >
            <option value="">
              Varsayılan ({product.is_hidden === 1 ? "gizli" : "görünür"})
            </option>
            <option value="off">Görünür</option>
            <option value="on">Gizli</option>
          </select>
        </div>
      </div>
    </div>
  );
}

function ManualProductFields({
  action,
  categories,
  onUploaded,
  onUploadingChange,
  pending,
  product,
  state,
  uploading,
  variants,
}: {
  action: (formData: FormData) => void;
  categories: CategoryOption[];
  onUploaded: (url: string) => void;
  onUploadingChange: (pending: number) => void;
  pending: boolean;
  product: ProductInput;
  state: AdminActionState;
  uploading: number;
  variants: VariantInput[];
}) {
  const [drafts, setDrafts] = useState<VariantDraft[]>(() =>
    variants.map((variant) => ({
      key: `variant-${variant.id}`,
      id: variant.id,
      name: variant.name,
      price: variant.price === null ? "" : String(variant.price),
      stock: variant.stock === null ? "" : String(variant.stock),
      imageUrlsText: variant.images
        .filter((url) => !isProductImageUrl(url))
        .join(", "),
      uploads: variant.images.filter(isProductImageUrl),
      isHidden: variant.is_hidden === 1,
    }))
  );

  const payload = drafts.map((draft) => ({
    id: draft.id,
    name: draft.name,
    price: draft.price,
    stock: draft.stock,
    imageUrls: draft.imageUrlsText
      .split(/[,\n\r]+/)
      .map((url) => url.trim())
      .filter(Boolean),
    uploads: draft.uploads,
    isHidden: draft.isHidden,
  }));

  return (
    <form action={action} className="space-y-6">
      <input name="productId" type="hidden" value={product.id} />
      <input name="variants" type="hidden" value={JSON.stringify(payload)} />

      <div className="rounded-2xl border border-zinc-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-bold text-zinc-800">Ürün bilgileri</p>
          <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-xs font-semibold text-zinc-500">
            Manuel ürün · /urun/{product.slug}
          </span>
        </div>

        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div>
            <label className={labelClass} htmlFor="edit-product-name">
              Ürün adı
            </label>
            <input
              className={inputClass}
              defaultValue={product.name}
              id="edit-product-name"
              name="name"
              required
            />
            <p className="mt-1 text-xs leading-5 text-zinc-500">
              Mağazada ürün adının başına marka kodu otomatik eklenir.
            </p>
          </div>
          <div>
            <label className={labelClass} htmlFor="edit-product-code">
              Ürün kodu
            </label>
            <input
              className={inputClass}
              defaultValue={product.code}
              id="edit-product-code"
              name="code"
              required
            />
            <p className="mt-1 text-xs leading-5 text-zinc-500">
              Temel ürün kodu (ön/son ek olmadan).
            </p>
          </div>

          <CategorySelect
            categories={categories}
            defaultValue={product.category_id}
            id="edit-product-category"
          />

          <div>
            <label className={labelClass} htmlFor="edit-product-tags">
              Etiketler
            </label>
            <input
              className={inputClass}
              defaultValue={product.tags ?? ""}
              id="edit-product-tags"
              name="tags"
              placeholder="Virgülle ayırın"
            />
          </div>

          <div className="md:col-span-2">
            <label className={labelClass} htmlFor="edit-product-image-urls">
              Ürün görselleri (virgülle ayırın)
            </label>
            <textarea
              className={`${inputClass} min-h-20`}
              defaultValue={product.images.join(", ")}
              id="edit-product-image-urls"
              name="imageUrls"
              placeholder="https://ornek.com/1.jpg, https://ornek.com/2.jpg"
            />
            <p className="mt-1 text-xs text-zinc-400">
              Girilen http(s) adresleri sunucuya indirilir ve optimize edilir.
              Varyant görselleri aşağıdan eklenir.
            </p>
          </div>

          <div className="md:col-span-2">
            <label className={labelClass} htmlFor="edit-product-description">
              Bu markaya özel açıklama
            </label>
            <textarea
              className={`${inputClass} min-h-24`}
              defaultValue={product.descriptionText}
              id="edit-product-description"
              name="description"
            />
            <p className="mt-1 text-xs leading-5 text-zinc-500">
              Değiştirdiğinizde yalnızca seçili markada saklanır. Diğer marka
              ortak açıklamayı kullanmaya devam eder.
            </p>
          </div>

          <div className="md:col-span-2">
            <label className={labelClass} htmlFor="edit-product-catalog-note">
              Katalog notu
            </label>
            <textarea
              className={`${inputClass} min-h-20`}
              defaultValue={product.catalogNote}
              id="edit-product-catalog-note"
              name="catalogNote"
              placeholder="Örn: Üzerine logo baskı yapılabilir, özel üretim 2-3 hafta sürer..."
            />
            <p className="mt-1 text-xs leading-5 text-zinc-500">
              Katalog Oluşturucu'da "Ürün notu" alanı açıkken bu metin ürün
              kartında gösterilir. Yalnızca seçili markada saklanır.
            </p>
          </div>

          <div className="space-y-3 md:col-span-2">
            <div className="flex flex-wrap gap-6">
              <label className="flex items-center gap-2 text-sm font-medium text-zinc-700">
                <input
                  className="h-4 w-4 accent-orange-600"
                  defaultChecked={product.is_featured === 1}
                  name="isFeatured"
                  type="checkbox"
                />
                Öne çıkan ürün (varsayılan)
              </label>
              <label className="flex items-center gap-2 text-sm font-medium text-zinc-700">
                <input
                  className="h-4 w-4 accent-orange-600"
                  defaultChecked={product.is_hidden === 1}
                  name="isHidden"
                  type="checkbox"
                />
                Sitede gizle (varsayılan)
              </label>
            </div>
            <SiteVisibilityFields product={product} />
          </div>
        </div>
      </div>

      <SeoFields product={product} />

      <div className="rounded-2xl border border-zinc-200 bg-zinc-100/60 p-4">
        <p className="mb-3 text-sm font-bold text-zinc-800">Varyantlar</p>
        <VariantEditor
          disabled={pending}
          onChange={setDrafts}
          onUploaded={onUploaded}
          onUploadingChange={onUploadingChange}
          showHidden
          variants={drafts}
        />
      </div>

      {state.message ? (
        <p className="text-sm font-medium text-green-700">{state.message}</p>
      ) : null}
      {state.error ? (
        <p className="text-sm font-medium text-red-600">{state.error}</p>
      ) : null}

      <button
        className="inline-flex items-center justify-center rounded-lg bg-orange-600 px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-orange-700 disabled:cursor-not-allowed disabled:opacity-60"
        disabled={pending || uploading > 0}
        type="submit"
      >
        {uploading > 0
          ? "Görseller yükleniyor..."
          : pending
            ? "Kaydediliyor..."
            : "Değişiklikleri Kaydet"}
      </button>
    </form>
  );
}

function SeoFields({ product }: { product: ProductInput }) {
  return (
    <div className="rounded-2xl border border-zinc-200 bg-white p-5">
      <p className="text-sm font-semibold text-zinc-800">
        Bu markaya özel SEO metinleri
      </p>
      <p className="mt-1 text-xs leading-5 text-zinc-500">
        Boş bırakılan alan ortak SEO metnine döner. SEO açıklamasının başına
        ürünün bu markadaki kodu otomatik eklenir.
      </p>
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <div>
          <label className={labelClass} htmlFor="product-meta-title">
            SEO başlığı
          </label>
          <input
            className={inputClass}
            defaultValue={product.meta_title ?? ""}
            id="product-meta-title"
            name="metaTitle"
            placeholder="Boş bırakılırsa ortak başlık kullanılır"
          />
        </div>
        <div>
          <label className={labelClass} htmlFor="product-meta-description">
            SEO açıklaması
          </label>
          <textarea
            className={`${inputClass} min-h-20`}
            defaultValue={product.meta_description ?? ""}
            id="product-meta-description"
            name="metaDescription"
            placeholder="Boş bırakılırsa ortak açıklama kullanılır"
          />
        </div>
      </div>
    </div>
  );
}

function XmlProductForm({
  action,
  pending,
  product,
  state,
  variants,
}: {
  action: (formData: FormData) => void;
  pending: boolean;
  product: ProductInput;
  state: AdminActionState;
  variants: VariantInput[];
}) {
  const gallery = dedupeImages([
    ...product.images,
    ...variants.flatMap((variant) => variant.images),
  ]);
  const [primaryImage, setPrimaryImage] = useState(
    product.primaryImage && gallery.includes(product.primaryImage)
      ? product.primaryImage
      : ""
  );

  return (
    <form action={action} className="space-y-6">
      <input name="productId" type="hidden" value={product.id} />

      <div className="rounded-2xl border border-zinc-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-sm font-bold text-zinc-800">
              XML beslemesinden yönetilir
            </p>
            <p className="text-xs text-zinc-500">
              Ad, kod, kategori ve görseller beslemeden gelir; açıklamayı marka
              bazında düzenleyebilirsiniz.
            </p>
          </div>
          <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-xs font-semibold text-zinc-500">
            Kod: {product.code}
          </span>
        </div>

        <dl className="mt-4 grid gap-3 text-sm md:grid-cols-2">
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wide text-zinc-400">
              Kategori
            </dt>
            <dd className="text-zinc-700">{product.categoryName ?? "-"}</dd>
          </div>
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wide text-zinc-400">
              Adres
            </dt>
            <dd className="text-zinc-700">/urun/{product.slug}</dd>
          </div>
        </dl>
      </div>

      <div className="rounded-2xl border border-zinc-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-sm font-bold text-zinc-800">Ana görsel</p>
            <p className="mt-1 text-xs leading-5 text-zinc-500">
              Ürün listesinde ve ürün detayında ilk gösterilen görseldir. Seçim
              yapılmazsa XML sırasındaki ilk görsel kullanılır.
            </p>
          </div>
          <input name="primaryImage" type="hidden" value={primaryImage} />
        </div>
        {gallery.length > 0 ? (
          <div className="mt-4 flex max-h-80 flex-wrap gap-3 overflow-y-auto pr-1">
            <button
              aria-pressed={primaryImage === ""}
              className={`flex h-24 w-24 flex-col items-center justify-center rounded-lg border-2 border-dashed px-2 text-center text-xs font-semibold transition ${
                primaryImage === ""
                  ? "border-orange-500 bg-orange-50 text-orange-700"
                  : "border-zinc-300 bg-white text-zinc-500 hover:border-zinc-400"
              }`}
              onClick={() => setPrimaryImage("")}
              type="button"
            >
              Otomatik
              <span className="mt-0.5 text-[10px] font-normal text-zinc-400">
                XML sırası
              </span>
            </button>
            {gallery.map((url) => {
              const selected = primaryImage === url;
              return (
                <button
                  aria-label="Ana görsel olarak seç"
                  aria-pressed={selected}
                  className={`relative h-24 w-24 overflow-hidden rounded-lg border-2 bg-white transition ${
                    selected
                      ? "border-orange-500 ring-2 ring-orange-500/25"
                      : "border-zinc-200 hover:border-zinc-400"
                  }`}
                  key={url}
                  onClick={() => setPrimaryImage(url)}
                  type="button"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    alt="Ürün görseli"
                    className="h-full w-full object-contain p-1"
                    src={url}
                  />
                  {selected ? (
                    <span className="absolute inset-x-0 bottom-0 bg-orange-600 py-0.5 text-center text-[10px] font-semibold text-white">
                      Ana görsel
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        ) : (
          <p className="mt-3 text-xs text-zinc-400">
            Bu üründe görsel bulunmuyor.
          </p>
        )}
      </div>

      <div className="rounded-2xl border border-zinc-200 bg-white p-5">
        <label className={labelClass} htmlFor="xml-product-description">
          Bu markaya özel açıklama
        </label>
        <textarea
          className={`${inputClass} min-h-24`}
          defaultValue={product.descriptionText}
          id="xml-product-description"
          name="description"
        />
        <p className="mt-1 text-xs leading-5 text-zinc-500">
          Değiştirdiğiniz metin yalnızca seçili markada saklanır ve sonraki XML
          güncellemelerinden etkilenmez. Alanı boş bırakıp kaydederseniz
          beslemeden gelen ortak açıklama kullanılır.
        </p>
      </div>

      <div className="rounded-2xl border border-zinc-200 bg-white p-5">
        <label className={labelClass} htmlFor="xml-product-catalog-note">
          Katalog notu
        </label>
        <textarea
          className={`${inputClass} min-h-20`}
          defaultValue={product.catalogNote}
          id="xml-product-catalog-note"
          name="catalogNote"
          placeholder="Örn: Üzerine logo baskı yapılabilir, özel üretim 2-3 hafta sürer..."
        />
        <p className="mt-1 text-xs leading-5 text-zinc-500">
          Katalog Oluşturucu'da "Ürün notu" alanı açıkken bu metin ürün
          kartında gösterilir. Yalnızca seçili markada saklanır.
        </p>
      </div>

      <div className="space-y-3 rounded-2xl border border-zinc-200 bg-white p-5">
        <div className="flex flex-wrap gap-6">
          <label className="flex items-center gap-2 text-sm font-medium text-zinc-700">
            <input
              className="h-4 w-4 accent-orange-600"
              defaultChecked={product.is_featured === 1}
              name="isFeatured"
              type="checkbox"
            />
            Öne çıkan ürün (varsayılan)
          </label>
          <label className="flex items-center gap-2 text-sm font-medium text-zinc-700">
            <input
              className="h-4 w-4 accent-orange-600"
              defaultChecked={product.is_hidden === 1}
              name="isHidden"
              type="checkbox"
            />
            Sitede gizle (varsayılan)
          </label>
        </div>
        <SiteVisibilityFields product={product} />
      </div>

      <SeoFields product={product} />

      <div className="overflow-x-auto rounded-2xl border border-zinc-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="bg-zinc-50 text-xs uppercase tracking-wide text-zinc-500">
            <tr>
              <th className="px-4 py-3 font-semibold">Varyant</th>
              <th className="px-4 py-3 font-semibold">Durum</th>
              <th className="px-4 py-3 font-semibold">Fiyat (TL)</th>
              <th className="px-4 py-3 font-semibold">Gizli</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {variants.map((variant) => (
              <tr key={variant.id}>
                <td className="px-4 py-3">
                  <p className="font-medium text-zinc-800">{variant.name}</p>
                  <p className="text-xs text-zinc-400">#{variant.id}</p>
                </td>
                <td className="px-4 py-3">
                  {variant.active ? (
                    <span className="rounded-full bg-green-100 px-2 py-0.5 text-xs font-semibold text-green-700">
                      Aktif
                    </span>
                  ) : (
                    <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-xs font-semibold text-zinc-500">
                      Pasif
                    </span>
                  )}
                </td>
                <td className="px-4 py-3">
                  <input
                    className={`${inputClass} max-w-40`}
                    defaultValue={variant.price ?? ""}
                    min="0"
                    name={`price_${variant.id}`}
                    placeholder="Boş = teklif"
                    step="0.01"
                    type="number"
                  />
                  <p className="mt-1 text-xs text-zinc-400">
                    Net: {formatPrice(variant.netPrice) ?? "—"}
                    {variant.discount !== null && variant.discount > 0
                      ? ` · %${Math.round(variant.discount * 100)} iskonto`
                      : ""}
                    {variant.stock !== null
                      ? ` · Stok: ${variant.stock.toLocaleString("tr-TR")}`
                      : ""}
                  </p>
                </td>
                <td className="px-4 py-3">
                  <input
                    className="h-4 w-4 accent-orange-600"
                    defaultChecked={variant.is_hidden === 1}
                    name={`hidden_${variant.id}`}
                    type="checkbox"
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {state.message ? (
        <p className="text-sm font-medium text-green-700">{state.message}</p>
      ) : null}
      {state.error ? (
        <p className="text-sm font-medium text-red-600">{state.error}</p>
      ) : null}

      <button
        className="inline-flex items-center justify-center rounded-lg bg-orange-600 px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-orange-700 disabled:cursor-not-allowed disabled:opacity-60"
        disabled={pending}
        type="submit"
      >
        {pending ? "Kaydediliyor..." : "Değişiklikleri Kaydet"}
      </button>
    </form>
  );
}
