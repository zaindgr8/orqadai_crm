import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Lets a second dev server (demo data preview) run with its own build folder.
  distDir: process.env.PM_DIST_DIR || ".next",
  // "Fill from Form A" uploads a PDF or photo (under Vercel's 4.5 MB request cap).
  experimental: { serverActions: { bodySizeLimit: "4mb" } },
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
