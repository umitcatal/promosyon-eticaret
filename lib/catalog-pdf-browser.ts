"use client";

import { buildCatalogDocDefinition, type CatalogPdfInput } from "./catalog-pdf";
import { pdfmakeInstanceFrom, type PdfmakeInstance } from "./pdfmake-instance";

let fontsRegistered = false;

async function registerBrowserFonts(): Promise<void> {
  if (fontsRegistered) return;
  const pdfmake = pdfmakeInstanceFrom(await import("pdfmake"));
  // Tarayıcı derlemesi yalnızca protokollü (http/https) adresleri URLResolver ile
  // indirir; göreli yollar vfs'de bulunamaz ve hata verir.
  const base = new URL("/fonts/", window.location.origin);
  const normal = new URL("DejaVuSans.ttf", base).href;
  const bold = new URL("DejaVuSans-Bold.ttf", base).href;
  pdfmake.setFonts({
    DejaVu: {
      normal,
      bold,
      // Oblique dosyası yok; italik istekleri düz yüze düşer.
      italics: normal,
      bolditalics: bold,
    },
  });
  fontsRegistered = true;
}

async function loadBrowserPdfmake(): Promise<PdfmakeInstance> {
  await registerBrowserFonts();
  return pdfmakeInstanceFrom(await import("pdfmake"));
}

export async function previewCatalogPdfBlob(input: CatalogPdfInput): Promise<Blob> {
  const pdfmake = await loadBrowserPdfmake();
  const pdf = pdfmake.createPdf(buildCatalogDocDefinition(input));
  return pdf.getBlob();
}

// Tarayıcı derlemesinde resolveUrls yalnızca docDefinition.images sözlüğünü işler;
// içerikteki {image: url} düğümleri layout sırasında vfs'e düşer ve protokollü URL
// indirilmez. Bu yüzden tüm görseller data URL'e çevrilir (base64 kolu desteklenir).
// Canvas üzerinden JPEG'e çevirmek aynı zamanda webp gibi pdfkit'in
// çözemediği formatları da halleder.
const browserImageCache = new Map<string, Promise<string | null>>();

function imageToDataUrl(src: string): Promise<string | null> {
  const cached = browserImageCache.get(src);
  if (cached) return cached;
  const pending = convertImageToDataUrl(src);
  browserImageCache.set(src, pending);
  return pending;
}

async function convertImageToDataUrl(src: string): Promise<string | null> {
  try {
    const response = await fetch(src);
    if (!response.ok) return null;
    const bitmap = await createImageBitmap(await response.blob());
    try {
      const maxSide = 900;
      const scale = Math.min(
        1,
        maxSide / Math.max(bitmap.width, bitmap.height)
      );
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const context = canvas.getContext("2d");
      if (!context) return null;
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL("image/jpeg", 0.8);
    } finally {
      bitmap.close();
    }
  } catch {
    return null;
  }
}

async function poolMap<T, R>(
  items: T[],
  limit: number,
  task: (item: T) => Promise<R>
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let next = 0;
  const workers = Array.from(
    { length: Math.min(limit, items.length) },
    async () => {
      while (true) {
        const index = next++;
        if (index >= items.length) return;
        results[index] = await task(items[index]);
      }
    }
  );
  await Promise.all(workers);
  return results;
}

export async function prepareBrowserImages(
  input: CatalogPdfInput
): Promise<CatalogPdfInput> {
  const { fields } = input.config;
  const limit = fields.image ? (fields.extraImages ? 4 : 1) : 0;
  const urls = new Set<string>();
  if (input.logo) urls.add(input.logo);
  for (const section of input.sections) {
    if (limit === 0) continue;
    for (const product of section.products) {
      for (const src of product.images.slice(0, limit)) urls.add(src);
    }
  }

  const dataUrl = new Map<string, string>();
  await poolMap([...urls], 6, async (url) => {
    const data = await imageToDataUrl(url);
    if (data !== null) dataUrl.set(url, data);
  });

  const convert = (src: string): string | null => dataUrl.get(src) ?? null;

  return {
    ...input,
    logo: input.logo ? convert(input.logo) : null,
    sections: input.sections.map((section) => ({
      ...section,
      products: section.products.map((product) => ({
        ...product,
        images:
          limit === 0
            ? []
            : product.images
                .slice(0, limit)
                .map(convert)
                .filter((src): src is string => src !== null),
      })),
    })),
  };
}
