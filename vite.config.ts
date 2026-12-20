import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";
import { catalogModule } from "./scripts/catalog.ts";

export default defineConfig(({ command }) => ({
  base: "./",
  plugins: [react()],
  resolve: {
    alias: { "explorer-catalog": catalogModule(command) },
  },
  test: {
    environment: "jsdom",
    setupFiles: "./tests/setup.ts",
    css: true,
    globals: true,
    pool: "threads",
    maxWorkers: 1,
    fileParallelism: false,
  },
}));
