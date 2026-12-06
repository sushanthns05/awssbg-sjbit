import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  resolve: { alias: { "@": path.resolve(__dirname, ".") } },
  test: {
    environment: "node",
    env: { DATABASE_URL: "file:./test.db?connection_limit=1", BREVO_API_KEY: "", EMAIL_FROM: "", EMAIL_REPLY_TO: "", EMAIL_OUTBOX: "", NEXT_PUBLIC_SITE_URL: "http://localhost:3000" },
    include: ["tests/**/*.test.ts"],
    globalSetup: ["tests/global-setup.ts"],
    fileParallelism: false,
    testTimeout: 30000,
    hookTimeout: 60000,
  },
});
