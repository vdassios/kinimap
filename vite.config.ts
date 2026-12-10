import { svelte } from "@sveltejs/vite-plugin-svelte";
import { configDefaults, defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [svelte()],
  test: {
    passWithNoTests: true,
    exclude: [...configDefaults.exclude, ".claude/**"],
  },
});
