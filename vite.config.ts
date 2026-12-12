import { cloudflare } from "@cloudflare/vite-plugin";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import { configDefaults, defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [svelte(), ...(process.env.VITEST ? [] : [cloudflare({ viteEnvironment: { name: "worker" } })])],
  build: {
    assetsInlineLimit: (file) => (file.endsWith(".woff2") ? false : undefined),
  },
  test: {
    passWithNoTests: true,
    exclude: [...configDefaults.exclude, ".claude/**"],
  },
});
