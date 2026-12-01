import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Lets a second dev server (demo data preview) run with its own build folder.
  distDir: process.env.PM_DIST_DIR || ".next",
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
