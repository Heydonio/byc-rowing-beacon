import type { NextConfig } from "next";

/**
 * Normal builds (Vercel): leave both env vars unset.
 * GitHub Pages build: STATIC_EXPORT=1 NEXT_PUBLIC_BASE_PATH=/byc-rowing-beacon npm run build
 * writes a plain static site to ./out
 */
const basePath = process.env.NEXT_PUBLIC_BASE_PATH || undefined;
const staticExport = process.env.STATIC_EXPORT === "1";

const nextConfig: NextConfig = {
  ...(staticExport ? { output: "export" as const, trailingSlash: true } : {}),
  basePath,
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
