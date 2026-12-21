import { randomUUID } from "node:crypto";
import { mkdir, open, readFile, rename, stat, unlink } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import * as pdfmakeModule from "pdfmake";
import { pdfmakeInstanceFrom } from "./pdfmake-instance";
import { UPLOAD_ROOT } from "./uploads";
import {
  buildCatalogDocDefinition,
  catalogResultToPdfInput,
  formatCatalogDate,
  type CatalogPdfInput,
} from "./catalog-pdf";
import { loadCatalogSections, type CatalogLoadResult } from "./catalog-products";
import { catalogScopeSummary, type CatalogConfig } from "./catalog-types";
import {
  getCatalogRow,
  setCatalogError,
  setCatalogReady,
  setCatalogGenerating,
  type CatalogRow,
} from "./catalog-store";
import { getSiteIdentity } from "./site-settings";
import { readSiteContact } from "./quote-contact";
import { readSiteTheme } from "./site-theme";
import { getSiteBaseUrl } from "./sites";

const CATALOG_ROOT = path.join(UPLOAD_ROOT, "catalogs");
const GENERATION_LOCK_ROOT = path.join(
  process.cwd(),
  "data",
  "catalog-generation"
);

const IMAGE_FETCH_TIMEOUT_MS = 15_000;
const MAX_REMOTE_IMAGE_BYTES = 15 * 1024 * 1024;
const IMAGE_MAX_WIDTH = 900;

let fontsRegistered = false;

function registerFonts(): void {
  if (fontsRegistered) return;
  const fontsDir = path.join(process.cwd(), "public", "fonts");
  const pdfmake = pdfmakeInstanceFrom(pdfmakeModule);
  pdfmake.setFonts({
    DejaVu: {
      normal: path.join(fontsDir, "DejaVuSans.ttf"),
      bold: path.join(fontsDir, "DejaVuSans-Bold.ttf"),
      // Oblique dosyası yok; italik istekleri düz yüze düşer.
      italics: path.join(fontsDir, "DejaVuSans.ttf"),
      bolditalics: path.join(fontsDir, "DejaVuSans-Bold.ttf"),
    },
  });
  pdfmake.setLocalAccessPolicy(() => true);
  pdfmake.setUrlAccessPolicy((url) => /^https?:\/\//i.test(url));
  fontsRegistered = true;
}

async function fetchRemoteImage(url: string): Promise<Buffer | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), IMAGE_FETCH_TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      redirect: "follow",
      headers: { accept: "image/*" },
    });
    if (!response.ok) return null;
    const contentLength = Number(response.headers.get("content-length") ?? "0");
    if (contentLength > MAX_REMOTE_IMAGE_BYTES) return null;
    const buffer = Buffer.from(await response.arrayBuffer());
    if (buffer.length > MAX_REMOTE_IMAGE_BYTES) return null;
    return buffer;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function isLocalUploadUrl(src: string): boolean {
  return src.startsWith("/uploads/");
}

async function toJpegDataUrl(buffer: Buffer): Promise<string | null> {
  try {
    const jpeg = await sharp(buffer, { limitInputPixels: 50_000_000 })
      .rotate()
      .resize({
        width: IMAGE_MAX_WIDTH,
        height: IMAGE_MAX_WIDTH,
        fit: "inside",
        withoutEnlargement: true,
      })
      .jpeg({ quality: 80 })
      .toBuffer();
    return `data:image/jpeg;base64,${jpeg.toString("base64")}`;
  } catch {
    return null;
  }
}

const imageCache = new Map<string, Promise<string | null>>();

export function prepareCatalogImage(src: string | null | undefined): Promise<string | null> {
  if (!src) return Promise.resolve(null);
  const cached = imageCache.get(src);
  if (cached) return cached;
  const task = (async (): Promise<string | null> => {
    let buffer: Buffer | null = null;
    if (isLocalUploadUrl(src)) {
      const segments = src.split("/").filter(Boolean);
      const filePath = path.join(UPLOAD_ROOT, ...segments.slice(1));
      buffer = await readFile(filePath).catch(() => null);
    } else if (/^https?:\/\//i.test(src)) {
      buffer = await fetchRemoteImage(src);
    } else if (/^data:image\//i.test(src)) {
      return src;
    }
    if (!buffer) return null;
    return toJpegDataUrl(buffer);
  })();
  imageCache.set(src, task);
  return task;
}

function mapToPdfInput(
  result: CatalogLoadResult,
  config: CatalogConfig,
  siteName: string,
  logo: string | null,
  website: string,
  email: string | null,
  phone: string | null,
  dateLabel: string
): CatalogPdfInput {
  return catalogResultToPdfInput(
    result,
    config,
    siteName,
    logo,
    website,
    email,
    phone,
    dateLabel
  );
}

function catalogImageLimit(config: CatalogConfig): number {
  if (!config.fields.image) return 0;
  return config.fields.extraImages ? 4 : 1;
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

export async function preparePdfImages(input: CatalogPdfInput): Promise<CatalogPdfInput> {
  const limit = catalogImageLimit(input.config);
  const urls = new Set<string>();
  if (input.logo) urls.add(input.logo);
  for (const section of input.sections) {
    if (limit === 0) continue;
    for (const product of section.products) {
      for (const src of product.images.slice(0, limit)) urls.add(src);
    }
  }

  const prepared = new Map<string, string | null>();
  await poolMap([...urls], 6, async (src) => {
    prepared.set(src, await prepareCatalogImage(src));
  });

  const convert = (src: string | null): string | null =>
    src ? prepared.get(src) ?? null : null;

  return {
    ...input,
    logo: convert(input.logo),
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

async function withCatalogLock<T>(uuid: string, operation: () => Promise<T>): Promise<T> {
  await mkdir(GENERATION_LOCK_ROOT, { recursive: true });
  const lockPath = path.join(GENERATION_LOCK_ROOT, `${uuid}.lock`);
  const lock = await open(lockPath, "wx").catch((error: NodeJS.ErrnoException) => {
    if (error.code === "EEXIST") {
      throw new Error("Bu katalog için üretim zaten sürüyor. Lütfen bekleyin.");
    }
    throw error;
  });
  try {
    return await operation();
  } finally {
    await lock.close();
    await unlink(lockPath).catch(() => undefined);
  }
}

export async function generateCatalogPdf(siteId: number, catalogId: number): Promise<{ size: number; url: string }> {
  const row = getCatalogRow(siteId, catalogId);
  if (!row) throw new Error("Katalog bulunamadı.");

  return withCatalogLock(row.uuid, async () => {
    let config: CatalogConfig;
    try {
      config = JSON.parse(row.config_json) as CatalogConfig;
    } catch {
      throw new Error("Katalog ayarları okunamadı.");
    }

    setCatalogGenerating(siteId, catalogId);
    try {
      registerFonts();
      const result = loadCatalogSections(siteId, config);
      const identity = getSiteIdentity(siteId);
      const contact = readSiteContact(siteId);
      const theme = readSiteTheme(siteId);
      const dateLabel = formatCatalogDate(new Date());

      let input = mapToPdfInput(
        result,
        config,
        identity.siteName,
        identity.logoUrl,
        getSiteBaseUrl(siteId),
        contact.email,
        contact.phoneDisplay ?? contact.landlineDisplay,
        dateLabel
      );
      input = await preparePdfImages(input);

      const doc = buildCatalogDocDefinition(input);
      const pdfmake = pdfmakeInstanceFrom(pdfmakeModule);
      const pdf = pdfmake.createPdf(doc, { unbreakableOverflow: "allowBreak" });
      await mkdir(CATALOG_ROOT, { recursive: true });
      const tempPath = path.join(CATALOG_ROOT, `.${row.uuid}-${randomUUID()}.tmp`);
      const finalPath = path.join(CATALOG_ROOT, `${row.uuid}.pdf`);
      try {
        await pdf.write(tempPath);
        await rename(tempPath, finalPath);
      } catch (error) {
        await unlink(tempPath).catch(() => undefined);
        throw error;
      }

      const info = await stat(finalPath);
      const scopeSummary = catalogScopeSummary(config, result.productCount, result.categoryNames);
      setCatalogReady(siteId, catalogId, info.size, scopeSummary);
      return { size: info.size, url: `/uploads/catalogs/${row.uuid}.pdf` };
    } catch (error) {
      setCatalogError(siteId, catalogId, (error as Error).message);
      throw error;
    }
  });
}

export async function removeCatalogPdf(row: Pick<CatalogRow, "uuid">): Promise<void> {
  const filePath = path.join(CATALOG_ROOT, `${row.uuid}.pdf`);
  await unlink(filePath).catch((error: NodeJS.ErrnoException) => {
    if (error.code !== "ENOENT") {
      console.error("Katalog PDF'i silinemedi.", error.code);
    }
  });
}

export function catalogThemeColor(siteId: number): string {
  return readSiteTheme(siteId).primary;
}
