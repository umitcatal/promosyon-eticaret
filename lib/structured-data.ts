import type { SiteContact } from "./quote-contact";
import { absoluteUrl } from "./seo";
import type { SiteIdentity } from "./site-settings";

export type JsonLdObject = Record<string, unknown>;

function absolute(baseUrl: string, path: string | null): string | null {
  return path ? absoluteUrl(baseUrl, path) : null;
}

export function organizationJsonLd(
  identity: SiteIdentity,
  baseUrl: string,
  contact: SiteContact
): JsonLdObject {
  const data: JsonLdObject = {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: identity.siteName,
    url: baseUrl,
  };

  const logo = absolute(baseUrl, identity.logoUrl ?? identity.ogImageUrl);
  if (logo) data.logo = logo;
  if (contact.phone) data.telephone = contact.phone;
  if (contact.email) data.email = contact.email;
  if (contact.address) {
    data.address = {
      "@type": "PostalAddress",
      streetAddress: contact.address,
      addressCountry: "TR",
    };
  }

  return data;
}

export function websiteJsonLd(
  identity: SiteIdentity,
  baseUrl: string
): JsonLdObject {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: identity.siteName,
    url: baseUrl,
    potentialAction: {
      "@type": "SearchAction",
      target: `${baseUrl}/arama?q={search_term_string}`,
      "query-input": "required name=search_term_string",
    },
  };
}

export function breadcrumbJsonLd(
  baseUrl: string,
  items: { name: string; href: string }[]
): JsonLdObject {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: absolute(baseUrl, item.href) ?? baseUrl,
    })),
  };
}

export function productJsonLd(input: {
  baseUrl: string;
  name: string;
  description: string;
  sku: string;
  image: string | null;
  urlPath: string;
  brandName: string;
  categoryName: string | null;
  dateModified?: string | null;
}): JsonLdObject {
  const data: JsonLdObject = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: input.name,
    sku: input.sku,
    url: absolute(input.baseUrl, input.urlPath) ?? input.baseUrl,
    brand: { "@type": "Brand", name: input.brandName },
  };

  if (input.description) data.description = input.description;
  const image = absolute(input.baseUrl, input.image);
  if (image) data.image = [image];
  if (input.categoryName) data.category = input.categoryName;
  if (input.dateModified) data.dateModified = input.dateModified;

  return data;
}
