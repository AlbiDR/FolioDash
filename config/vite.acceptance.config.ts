import { fileURLToPath } from "node:url";
import { mergeConfig } from "vite";
import app, { OWN_ENV_FILES } from "./vite.config.ts";

/** Local, explicitly marked build. This is never the production build or a deployment target. */
export default mergeConfig(app, {
  envDir: OWN_ENV_FILES,
  define: { __SYNTHETIC_ACCEPTANCE__: "true" },
  build: { outDir: fileURLToPath(new URL("../dist/acceptance/web", import.meta.url)) },
  preview: { host: "localhost", port: 1234, strictPort: true },
});
