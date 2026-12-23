import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": path.resolve("src"), "server-only": path.resolve("tests/empty.ts") } },
  test: { include: ["tests/db/**/*.test.ts", "tests/unit/**/*.test.ts"], testTimeout: 20_000 },
});
