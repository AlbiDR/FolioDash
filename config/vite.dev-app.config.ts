import { fileURLToPath } from "node:url";
import { mergeConfig } from "vite";
import { devAppPlugin } from "./local-apps.ts";
import app from "./vite.config.ts";

/**
 * FolioDash Dev: the source as it is being edited, beside the installed app. It is only ever served, never built. The
 * synthetic identity keeps a Google account connected here away from the ordinary spreadsheet.
 */
export default mergeConfig(app, {
  define: {
    __SYNTHETIC_ACCEPTANCE__: "true",
    // No real key: the demo's own price service takes any. With it the demo opens with market prices on.
    "import.meta.env.VITE_DEMO_PRICE_KEY": JSON.stringify("123456789"),
  },
  // Its own prepared packages, so it can run beside `npm run dev`.
  cacheDir: fileURLToPath(new URL("../node_modules/.vite-dev-app", import.meta.url)),
  server: { host: "localhost", port: 12345, strictPort: true },
  plugins: [devAppPlugin()],
});
