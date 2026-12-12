import { bindings, defineConfig } from "cf/config";

export default defineConfig({
  worker: {
    name: "kinimap",
    compatibilityDate: "2026-12-01",
    entrypoint: "worker/index.ts",
    assets: {
      runWorkerFirst: ["/api/*"],
    },
    env: {
      DB: bindings.d1({
        name: "athens-map",
        id: "00000000-0000-4000-8000-000000000000",
      }),
      PHOTOS: bindings.r2({
        name: "kinimap-photos",
      }),
    },
  },
});
