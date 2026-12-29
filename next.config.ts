import type { NextConfig } from "next";

// Every page shows live patient data behind a login, so pages render per
// request and cacheComponents / partialPrefetching are left off.
const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Chat history files uploaded on the Import page.
  experimental: { serverActions: { bodySizeLimit: "20mb" } },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
