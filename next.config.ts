import type { NextConfig } from "next";
import { OPTIMIZABLE_IMAGE_HOSTS } from "./lib/image-hosts";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  {
    key: "Referrer-Policy",
    value: "strict-origin-when-cross-origin",
  },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=()",
  },
  {
    key: "Content-Security-Policy-Report-Only",
    value:
      "default-src 'self'; img-src 'self' data: https:; script-src 'self' 'unsafe-inline' https://www.googletagmanager.com https://www.google-analytics.com; style-src 'self' 'unsafe-inline'; font-src 'self' data:; connect-src 'self' https://www.google-analytics.com https://region1.google-analytics.com; frame-src https://www.googletagmanager.com; object-src 'none'; base-uri 'self'; form-action 'self'",
  },
];

if (process.env.NODE_ENV === "production") {
  securityHeaders.push({
    key: "Strict-Transport-Security",
    value: "max-age=31536000; includeSubDomains",
  });
}

const nextConfig: NextConfig = {
  cacheComponents: true,
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // Katalog PDF'leri token parametreli paylaşıldığı için yönlendiren bilgisi sızmamalı.
      {
        source: "/uploads/catalogs/:path*",
        headers: [{ key: "Referrer-Policy", value: "no-referrer" }],
      },
    ];
  },
  async rewrites() {
    return {
      beforeFiles: [
        {
          source: "/uploads/:path*",
          destination: "/api/uploads/:path*",
        },
      ],
      afterFiles: [],
      fallback: [],
    };
  },
  serverExternalPackages: [
    "better-sqlite3",
    "sharp",
    "nodemailer",
    // pdfmake zinciri dev'de Turbopack tarafından sanal URL'lerle paketlendiğinde
    // unicode-properties `readFileSync(new URL('./data.trie', import.meta.url))` ile çöküyor.
    "pdfmake",
    "pdfkit",
    "fontkit",
    "unicode-properties",
    "unicode-trie",
    "tiny-inflate",
  ],
  experimental: {
    globalNotFound: true,
    serverActions: {
      bodySizeLimit: "8mb",
    },
  },
  images: {
    remotePatterns: OPTIMIZABLE_IMAGE_HOSTS.map((hostname) => ({
      protocol: "https" as const,
      hostname,
      pathname: "/**",
    })),
  },
};

export default nextConfig;
