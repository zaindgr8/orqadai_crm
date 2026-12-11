import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Lets a second dev server (demo data preview) run with its own build folder.
  distDir: process.env.PM_DIST_DIR || ".next",
  // "Fill from Form A" uploads a PDF or photo (under Vercel's 4.5 MB request cap).
  experimental: {
    serverActions: { bodySizeLimit: "4mb" },
    // Engage listing uploads (Form A PDFs, photos, voice notes); each route checks its own limit.
    proxyClientMaxBodySize: "30mb",
    // Pages already visited (2 min) or fetched ahead (3 min) open instantly from the browser's
    // router cache. Saving a form still refreshes them.
    staleTimes: { dynamic: 120, static: 180 },
  },
  // Engage reads prompt templates and portal mappings from disk at runtime.
  outputFileTracingIncludes: {
    "/api/proptech/**": ["./prompts/proptech/**", "./mappings/**"],
  },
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
