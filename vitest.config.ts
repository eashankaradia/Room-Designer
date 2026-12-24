import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

export default defineConfig({
  test: { include: ["tests/**/*.test.ts"] },
  resolve: { alias: { "server-only": fileURLToPath(new URL("./tests/stubs/empty.ts", import.meta.url)), "@": fileURLToPath(new URL("./src", import.meta.url)) } },
});
