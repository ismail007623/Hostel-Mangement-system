/** @type {import('next').NextConfig} */
const nextConfig = {
  // Monostack: the API lives in this same Next.js app under
  // src/app/api/v1/... (ported from the FastAPI backend), so no
  // proxy rewrites are needed — one application, one deployment.
};

module.exports = nextConfig;
