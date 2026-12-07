import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // GitHub Pages build (see .github/workflows/pages.yml)
  ...(process.env.GITHUB_PAGES && {
    output: "export" as const,
    basePath: process.env.BASE_PATH,
    trailingSlash: true,
    images: { unoptimized: true },
  }),
  /* config options here */
  devIndicators: false,
  // next/image does not add basePath to src, so public/ paths read it from here.
  env: { NEXT_PUBLIC_BASE_PATH: process.env.GITHUB_PAGES ? (process.env.BASE_PATH ?? "") : "" },
  cacheComponents: !process.env.GITHUB_PAGES,
  partialPrefetching: !process.env.GITHUB_PAGES,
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
