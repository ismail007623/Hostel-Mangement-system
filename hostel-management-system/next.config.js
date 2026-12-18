/** @type {import('next').NextConfig} */
const nextConfig = {
  // Monostack: the API lives in this same Next.js app under
  // src/app/api/v1/... (ported from the FastAPI backend), so no
  // proxy rewrites are needed — one application, one deployment.
  async headers() {
    return [
      {
        // The service worker must never be cached by the browser/CDN,
        // or PWA updates would not reach installed users.
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Service-Worker-Allowed", value: "/" },
        ],
      },
      {
        source: "/manifest.webmanifest",
        headers: [{ key: "Cache-Control", value: "public, max-age=3600" }],
      },
    ];
  },
};

module.exports = nextConfig;
