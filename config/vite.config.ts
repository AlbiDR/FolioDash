import { execFileSync } from "node:child_process";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import { contentSecurityPolicyPlugin } from "./content-security-policy.ts";
import { buildLabelPlugin, tidyPagePlugin } from "./page.ts";
import { serviceWorkerPlugin } from "./pwa.ts";

/** Which commit this build was made from, with "-dirty" if it holds changes that are not committed. A build with no git around says so.
 * FOLIODASH_BUILD_STAMP pins the whole label, so two builds can be compared byte for byte (see scripts/verify/output/oracle.ts). */
function buildStamp(): string {
  const pinned = process.env["FOLIODASH_BUILD_STAMP"];
  if (pinned !== undefined && pinned !== "") return pinned;
  let revision = "unknown";
  try {
    revision = execFileSync("git", ["describe", "--always", "--dirty", "--abbrev=7"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    // Built outside a git checkout.
  }
  return `${revision} - built ${new Date().toISOString().slice(0, 16).replace("T", " ")} UTC`;
}

const root = fileURLToPath(new URL("../src/interfaces/web", import.meta.url));

/** Where an app that is only for this machine reads its private .env files. */
export const OWN_ENV_FILES = root;

export default defineConfig({
  root,
  base: "./",
  // A private .env file on this machine would put a real Google client into the build that the audits open with a made-up
  // one, so this folder is named, which holds none. `false` would drop the environment's variables too, and the release
  // gets its client from there. An app shown on this machine names OWN_ENV_FILES.
  envDir: import.meta.dirname,
  build: {
    outDir: fileURLToPath(new URL("../dist/web", import.meta.url)),
    emptyOutDir: true,
    target: "es2023",
    // The helper for browsers without module preload. They open every page without it, only without the early fetch.
    modulePreload: { polyfill: false },
  },
  define: { __SYNTHETIC_ACCEPTANCE__: "false" },
  plugins: [buildLabelPlugin(buildStamp()), tidyPagePlugin(), contentSecurityPolicyPlugin(), serviceWorkerPlugin()],
  oxc: { jsx: { runtime: "automatic", importSource: "preact" } },
});
