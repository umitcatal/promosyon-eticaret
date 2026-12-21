import { lookup } from "node:dns/promises";
import { readFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { getCurrentUser } from "@/lib/auth";
import { UPLOAD_ROOT } from "@/lib/uploads";

const MAX_IMAGE_BYTES = 15 * 1024 * 1024;
const FETCH_TIMEOUT_MS = 15_000;
const IMAGE_MAX_WIDTH = 900;

const SEGMENT_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;

function isPrivateIp(address: string): boolean {
  if (address.includes(":")) {
    const lower = address.toLowerCase();
    if (lower === "::1") return true;
    if (lower.startsWith("fe80") || lower.startsWith("fc") || lower.startsWith("fd")) {
      return true;
    }
    const mapped = lower.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mapped) return isPrivateIp(mapped[1]);
    return false;
  }
  const parts = address.split(".").map(Number);
  if (parts.length !== 4 || parts.some((part) => Number.isNaN(part))) return true;
  const [a, b] = parts;
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168)
  );
}

async function resolveIsPublic(url: URL): Promise<boolean> {
  const addresses = await lookup(url.hostname, { all: true });
  return addresses.every((entry) => !isPrivateIp(entry.address));
}

async function loadBuffer(url: URL): Promise<Buffer | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      redirect: "follow",
      headers: { accept: "image/*" },
    });
    if (!response.ok) return null;
    const buffer = Buffer.from(await response.arrayBuffer());
    return buffer.length > MAX_IMAGE_BYTES ? null : buffer;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function toJpeg(buffer: Buffer): Promise<Buffer | null> {
  try {
    return await sharp(buffer, { limitInputPixels: 50_000_000 })
      .rotate()
      .resize({
        width: IMAGE_MAX_WIDTH,
        height: IMAGE_MAX_WIDTH,
        fit: "inside",
        withoutEnlargement: true,
      })
      .jpeg({ quality: 80 })
      .toBuffer();
  } catch {
    return null;
  }
}

export async function GET(request: Request): Promise<Response> {
  const user = await getCurrentUser();
  if (!user || user.role !== "admin") {
    return new Response("Yetkiniz yok", { status: 401 });
  }

  const url = new URL(request.url);
  const target = url.searchParams.get("url")?.trim() ?? "";

  if (target.startsWith("/uploads/")) {
    const segments = target.split("/").filter(Boolean);
    if (segments.length < 2 || !segments.every((s) => SEGMENT_PATTERN.test(s))) {
      return new Response("Geçersiz görsel", { status: 400 });
    }
    const filePath = path.join(UPLOAD_ROOT, ...segments.slice(1));
    const buffer = await readFile(filePath).catch(() => null);
    if (!buffer) return new Response("Bulunamadı", { status: 404 });
    const jpeg = await toJpeg(buffer);
    if (!jpeg) return new Response("İşlenemedi", { status: 422 });
    return new Response(new Uint8Array(jpeg), {
      headers: {
        "Content-Type": "image/jpeg",
        "Cache-Control": "public, max-age=86400",
        "X-Content-Type-Options": "nosniff",
      },
    });
  }

  let parsed: URL;
  try {
    parsed = new URL(target);
  } catch {
    return new Response("Geçersiz görsel adresi", { status: 400 });
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return new Response("Geçersiz görsel adresi", { status: 400 });
  }
  if (!(await resolveIsPublic(parsed).catch(() => false))) {
    return new Response("Erişim engellendi", { status: 403 });
  }

  const buffer = await loadBuffer(parsed);
  if (!buffer) return new Response("Bulunamadı", { status: 404 });
  const jpeg = await toJpeg(buffer);
  if (!jpeg) return new Response("İşlenemedi", { status: 422 });
  return new Response(new Uint8Array(jpeg), {
    headers: {
      "Content-Type": "image/jpeg",
      "Cache-Control": "public, max-age=86400",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
