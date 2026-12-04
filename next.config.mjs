const isDev = process.env.NODE_ENV !== "production";
/** Static export of the public site for Firebase Hosting (see scripts/build-frontend.mjs). */
const isStaticExport = process.env.NEXT_PUBLIC_STATIC_EXPORT === "1";

const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "frame-src https://www.google.com https://maps.google.com",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join("; ");

/** @type {import('next').NextConfig} */
const nextConfig = isStaticExport
  ? {
      // Firebase serves security headers itself (firebase.json).
      output: "export",
      outputFileTracingRoot: process.cwd(),
      trailingSlash: true,
      images: { unoptimized: true },
      reactStrictMode: true,
    }
  : {
      poweredByHeader: false,
      reactStrictMode: true,
      // Speaker photo uploads in the admin go through server actions (photos are checked to be ≤ 4 MB).
      experimental: { serverActions: { bodySizeLimit: "5mb" } },
      async headers() {
        return [
          {
            source: "/(.*)",
            headers: [
              { key: "Content-Security-Policy", value: csp },
              { key: "X-Content-Type-Options", value: "nosniff" },
              { key: "X-Frame-Options", value: "DENY" },
              { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
              { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=(), interest-cohort=()" },
              { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
            ],
          },
        ];
      },
    };

export default nextConfig;
