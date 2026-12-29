import type { NextConfig } from "next";

// Every page shows live patient data behind a login, so pages render per
// request and cacheComponents / partialPrefetching are left off.
const nextConfig: NextConfig = {
  poweredByHeader: false,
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
