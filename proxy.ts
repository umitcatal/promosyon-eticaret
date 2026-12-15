import { NextResponse, type NextRequest } from "next/server";
import { contentPathExists } from "@/lib/content-existence";
import { findRedirect } from "@/lib/redirects";
import {
  getDefaultSiteId,
  getSiteBaseUrl,
  hasConfiguredHosts,
  isConfiguredHost,
  isLoopbackHost,
  parseSiteId,
  resolveSiteIdByHost,
} from "@/lib/sites";

const SESSION_COOKIE_NAME = "promosyon_session";

const STATIC_FILE = /\.[a-zA-Z0-9]+$/;
const SITE_PREFIX = /^\/(\d+)(\/.*)?$/;

function isBypassed(pathname: string): boolean {
  return (
    pathname.startsWith("/_next/") ||
    pathname.startsWith("/api/") ||
    pathname.startsWith("/uploads/") ||
    pathname === "/favicon.ico" ||
    pathname.startsWith("/favicon/")
  );
}

function buildRedirectUrl(
  request: NextRequest,
  destination: string
): URL {
  const external = /^https?:\/\//i.test(destination);
  const target = external
    ? new URL(destination)
    : new URL(destination, request.nextUrl.origin);

  if (!destination.includes("?") && request.nextUrl.search) {
    target.search = request.nextUrl.search;
  }

  return target;
}

function isRedirectSafePath(pathname: string): boolean {
  return !(
    pathname === "/admin" ||
    pathname.startsWith("/admin/") ||
    pathname === "/hesabim" ||
    pathname.startsWith("/hesabim/")
  );
}

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  if (isBypassed(pathname)) return NextResponse.next();

  const host =
    request.headers.get("x-forwarded-host") ?? request.headers.get("host");

  const prefixMatch = pathname.match(SITE_PREFIX);
  const prefixSiteId = prefixMatch ? parseSiteId(prefixMatch[1]) : null;

  // Next, mutlak rewrite hedefini origin'e göre dış istek sayıp kendine
  // yeniden gönderebilir. Bu iç istek yalnızca render edilir; aksi halde
  // önek kuralı 301, 404 rewrite'ı da kendini sonsuz yeniden yazar. İşaret
  // yalnızca site önekli yollarda geçerlidir: Server Action redirect'inin
  // yeniden oluşturduğu iç istek bu başlığı hedef yola taşıdığı için, öneksiz
  // yolları iç rewrite sanmak yönlendirmeyi atlatıp [site] segmentine düşürür.
  const isInternalRewrite =
    prefixSiteId !== null && request.headers.get("x-site-rewrite") === "1";
  if (isInternalRewrite) return NextResponse.next();

  // Tanımlı alan adları dışındaki genel erişim, aynı içeriğin kopya bir
  // adreste servis edilmesini önlemek için production'da kapatılır.
  if (
    process.env.NODE_ENV === "production" &&
    hasConfiguredHosts() &&
    !isLoopbackHost(host) &&
    !isConfiguredHost(host)
  ) {
    return new NextResponse("Site bulunamadı.", {
      status: 404,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "X-Robots-Tag": "noindex",
      },
    });
  }

  const resolvedSiteId = resolveSiteIdByHost(host);
  const siteId = parseSiteId(resolvedSiteId) ?? getDefaultSiteId();

  if (!prefixMatch && isRedirectSafePath(pathname)) {
    const rule = findRedirect(siteId, pathname);
    if (rule) {
      const target = buildRedirectUrl(request, rule.destination);

      // Rewrite kuralında adres çubuğu değişmez: hedef içerik kaynak adreste
      // servis edilir. Böylece Google Ads final URL'i açılan URL ile aynı kalır
      // ve yönlendirme zinciri oluşmaz. Hedef, site önekli iç rewrite ile
      // render edilir; döngüyü site rewrite'ıyla aynı x-site-rewrite işareti
      // engeller.
      if (rule.mode === "rewrite") {
        if (/^https?:\/\//i.test(rule.destination)) {
          // Eski/bozuk kayıtlarda harici hedefe düşüne karşı fallback.
          return NextResponse.redirect(target, rule.statusCode);
        }

        const destPath = target.pathname;
        const rewriteTarget = new URL(
          `/${siteId}${destPath === "/" ? "" : destPath}${target.search}`,
          request.url
        );
        rewriteTarget.protocol = "http:";

        const headers = new Headers(request.headers);
        headers.set("x-site-rewrite", "1");
        return NextResponse.rewrite(rewriteTarget, { request: { headers } });
      }

      return NextResponse.redirect(target, rule.statusCode);
    }
  }

  if (STATIC_FILE.test(pathname)) return NextResponse.next();

  const hasSession = Boolean(request.cookies.get(SESSION_COOKIE_NAME)?.value);

  if (
    !hasSession &&
    (pathname.startsWith("/admin") || pathname.startsWith("/hesabim"))
  ) {
    const loginUrl = new URL("/giris", getSiteBaseUrl(siteId));
    loginUrl.searchParams.set("next", pathname + search);
    return NextResponse.redirect(loginUrl);
  }

  if (prefixMatch) {
    const rest = prefixMatch[2] ?? "";
    const isAccountArea =
      rest === "/admin" ||
      rest.startsWith("/admin/") ||
      rest === "/hesabim" ||
      rest.startsWith("/hesabim/");

    // Yönetim/hesap yolları site önekiyle çalışmaya devam eder; mağaza
    // yolları ise canonical alan adına kalıcı olarak yönlendirilir.
    if (prefixSiteId !== null && !isAccountArea) {
      const target = new URL(rest || "/", getSiteBaseUrl(prefixSiteId));
      target.search = search;
      return NextResponse.redirect(target, 301);
    }

    const response = NextResponse.next();
    response.headers.set("X-Robots-Tag", "noindex, nofollow");
    return response;
  }

  // Cache Components ile akış başladıktan sonra notFound() durum kodunu
  // değiştiremiyor; eksik içerikleri burada gerçek 404'e çeviriyoruz.
  if (
    (request.method === "GET" || request.method === "HEAD") &&
    !contentPathExists(siteId, pathname)
  ) {
    return NextResponse.rewrite(new URL("/_not-found", request.url));
  }

  // Rewrite hedefi düz HTTP olmalı: istekleri TLS sonlandıran nginx'ten
  // sonra Next http üzerinde dinler, https hedef kendine istekte TLS el
  // sıkışması hatası (500) verir. Origin farklıysa Next bu isteği kendine
  // iletir; döngüyü isInternalRewrite kontrolü engeller.
  const target = new URL(
    `/${siteId}${pathname === "/" ? "" : pathname}`,
    request.url
  );
  target.protocol = "http:";
  target.search = search;

  const headers = new Headers(request.headers);
  headers.set("x-site-rewrite", "1");

  return NextResponse.rewrite(target, { request: { headers } });
}

export const config = {
  matcher: ["/((?!_next/static|_next/image).*)"],
};
