import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import react from "@vitejs/plugin-react";
import { loadConfigFromFile, mergeConfig, type UserConfig } from "vite";
import { defineConfig } from "vitest/config";
import { catalogModule } from "./scripts/catalog.ts";

const LOCAL_CONFIG_FILES = [
  "vite.config.local.json",
  "vite.config.local.ts",
  "vite.config.local.mjs",
  "vite.config.local.js",
] as const;

async function loadLocalOverride(env: { command: "build" | "serve"; mode: string }): Promise<UserConfig | undefined> {
  for (const filename of LOCAL_CONFIG_FILES) {
    const filePath = resolve(process.cwd(), filename);
    if (!existsSync(filePath)) continue;
    if (filename.endsWith(".json")) {
      return JSON.parse(readFileSync(filePath, "utf8")) as UserConfig;
    }
    const loaded = await loadConfigFromFile(env, filePath);
    return loaded?.config;
  }
  return undefined;
}

export default defineConfig(async ({ command, mode }) => {
  const baseConfig: UserConfig = {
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
  };
  const localOverride = await loadLocalOverride({ command, mode });
  return localOverride ? mergeConfig(baseConfig, localOverride) : baseConfig;
});
