import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { db } from "@/lib/db";
import { firstImage, parseSqliteDate } from "@/lib/format";
import { siteVisibleWhere } from "@/lib/product-visibility";
import { absoluteImages, cleanPath, isSafeSlug } from "@/lib/seo";
import { getRequestSiteId } from "@/lib/site-request";
import { getSiteBaseUrl } from "@/lib/sites";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  await connection();

  const siteId = await getRequestSiteId();
  const baseUrl = getSiteBaseUrl(siteId);
  const visible = siteVisibleWhere(siteId, "p");

  // categories has no updated_at, so lastmod rolls up from the products the
  // page actually lists (own category plus direct children).
  const categories = db
    .prepare(
      `SELECT c.slug,
              (SELECT MAX(p.updated_at)
               FROM products p
               WHERE p.active = 1 AND ${visible}
                 AND (p.category_id = c.id
                      OR p.category_id IN
                         (SELECT id FROM categories child WHERE child.parent_id = c.id)
              )) AS lastmod
       FROM categories c
       WHERE c.active = 1`
    )
    .all() as { slug: string; lastmod: string | null }[];

  const products = db
    .prepare(
      `SELECT p.slug, p.updated_at, p.images AS product_images,
              p.primary_image AS primary_image,
              (SELECT v.images FROM variants v
               WHERE v.product_id = p.id AND v.active = 1 AND v.is_hidden = 0
                 AND v.images <> '[]'
               ORDER BY v.id LIMIT 1) AS first_images
       FROM products p
       WHERE p.active = 1 AND ${visible}`
    )
    .all() as {
    slug: string;
    updated_at: string;
    product_images: string;
    primary_image: string | null;
    first_images: string | null;
  }[];

  const productsLastmod = products.reduce<string | null>((latest, product) => {
    return latest === null || product.updated_at > latest
      ? product.updated_at
      : latest;
  }, null);

  const pages = db
    .prepare(
      "SELECT slug, updated_at FROM pages WHERE active = 1 AND site_id = ?"
    )
    .all(siteId) as { slug: string; updated_at: string }[];

  const references = db
    .prepare(
      "SELECT MAX(updated_at) AS lastmod FROM client_references WHERE site_id = ? AND active = 1"
    )
    .get(siteId) as { lastmod: string | null };

  const collections = db
    .prepare(
      "SELECT slug, updated_at FROM collections WHERE active = 1 AND site_id = ?"
    )
    .all(siteId) as { slug: string; updated_at: string }[];

  return [
    {
      url: `${baseUrl}/`,
      lastModified: productsLastmod
        ? parseSqliteDate(productsLastmod)
        : undefined,
      changeFrequency: "daily",
      priority: 1,
    },
    {
      url: `${baseUrl}/urunler`,
      lastModified: productsLastmod
        ? parseSqliteDate(productsLastmod)
        : undefined,
      changeFrequency: "daily",
      priority: 0.9,
    },
    ...(references.lastmod
      ? [
          {
            url: `${baseUrl}/referanslar`,
            lastModified: parseSqliteDate(references.lastmod),
            changeFrequency: "monthly" as const,
            priority: 0.4,
          },
        ]
      : []),
    ...categories
      .filter((category) => isSafeSlug(category.slug) && category.lastmod)
      .map((category) => ({
        url: `${baseUrl}/kategori/${category.slug}`,
        lastModified: category.lastmod
          ? parseSqliteDate(category.lastmod)
          : undefined,
        changeFrequency: "weekly" as const,
        priority: 0.7,
      })),
    ...products
      .filter((product) => isSafeSlug(product.slug))
      .map((product) => ({
        url: `${baseUrl}/urun/${product.slug}`,
        lastModified: parseSqliteDate(product.updated_at),
        changeFrequency: "weekly" as const,
        priority: 0.6,
        images: absoluteImages(
          baseUrl,
          product.primary_image?.trim() ||
            firstImage(product.product_images) ||
            firstImage(product.first_images)
        ),
      })),
    ...collections
      .filter((collection) => isSafeSlug(collection.slug))
      .map((collection) => ({
        url: `${baseUrl}/koleksiyon/${collection.slug}`,
        lastModified: parseSqliteDate(collection.updated_at),
        changeFrequency: "weekly" as const,
        priority: 0.6,
      })),
    ...pages
      .filter((page) => isSafeSlug(page.slug))
      .map((page) => ({
        url: `${baseUrl}${cleanPath(page.slug)}`,
        lastModified: parseSqliteDate(page.updated_at),
        changeFrequency: "monthly" as const,
        priority: 0.5,
      })),
  ];
}
