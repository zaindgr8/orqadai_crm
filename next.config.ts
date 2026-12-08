import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Lets a second dev server (demo data preview) run with its own build folder.
  distDir: process.env.PM_DIST_DIR || ".next",
  // "Fill from Form A" uploads a PDF or photo (under Vercel's 4.5 MB request cap).
  experimental: {
    serverActions: { bodySizeLimit: "4mb" },
    // Engage listing uploads (Form A PDFs, photos, voice notes); each route checks its own limit.
    proxyClientMaxBodySize: "30mb",
  },
  // Engage reads prompt templates, portal mappings and the Chrome extension from disk at runtime.
  outputFileTracingIncludes: {
    "/api/proptech/**": ["./prompts/proptech/**", "./mappings/**", "./extension/**"],
    "/api/ext/**": ["./mappings/**"],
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
