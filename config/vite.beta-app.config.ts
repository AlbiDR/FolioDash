import { fileURLToPath } from "node:url";
import { mergeConfig } from "vite";
import { betaAppPlugin } from "./local-apps.ts";
import app, { OWN_ENV_FILES } from "./vite.config.ts";

/** FolioDash Beta: the finished build under its own name and icons, for this machine only. The live site is built from vite.config.ts. */
export default mergeConfig(app, {
  envDir: OWN_ENV_FILES,
  build: { outDir: fileURLToPath(new URL("../dist/beta/web", import.meta.url)) },
  preview: { host: "localhost", port: 1234, strictPort: true },
  plugins: [betaAppPlugin()],
});
