import type { NextConfig } from "next";

/**
 * Portal pages are rendered per request, so their HTML must never be cached by
 * a browser or a CDN — otherwise a redeploy keeps serving yesterday's page (the
 * symptom: new code on the server, old screen in the browser). Hashed build
 * assets under /_next/static stay immutable, which is what makes them fast.
 */
const nextConfig: NextConfig = {
  poweredByHeader: false,
  async headers() {
    return [
      {
        source:
          "/((?!_next/static|_next/image|uploads|favicons|favicon.ico|robots.txt|sitemap.xml|manifest.webmanifest).*)",
        headers: [
          { key: "Cache-Control", value: "no-store, no-cache, must-revalidate, max-age=0" },
        ],
      },
    ];
  },
};

export default nextConfig;
