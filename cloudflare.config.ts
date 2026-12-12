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
        id: "ffb1850d-5a78-424d-9b1d-5e48216de8fa",
      }),
      PHOTOS: bindings.r2({
        name: "kinimap-photos",
      }),
    },
  },
});
