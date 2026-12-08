import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
      // "server-only" throws outside React Server Components; tests run on the server anyway.
      "server-only": path.resolve(__dirname, "tests/engage/server-only.ts"),
    },
  },
  test: {
    include: ["tests/**/*.test.ts"],
    environment: "node",
    // Some Engage modules load the CRM database module; tests never connect, and never to the live one.
    env: { DATABASE_URL: "postgres://test@127.0.0.1:1/test" },
  },
});
