// Captures every screen of the built app as a whole page, on the synthetic demo, at phone and desktop width in light and dark.
// `npm run capture:screens` builds first, so a picture can never show an older UI than the working tree, and writes the PNGs
// and a receipt (git revision, whether the tree was clean, digest of the build) to dist/screens, or to the folder in
// SCREENS_OUT. Unlike the README capture these pictures keep the sidebar, the top bar and the page background.
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import process from "node:process";
import { readFiles, treeDigest } from "../artifacts/pages.ts";
import { WAIT } from "../lib/audit-timing.ts";
import { DEMO_START, MOTION_SETTLED, SCREEN_HEADINGS, screenArrived } from "../lib/demo-page.ts";
import { withLocalBrowser } from "../lib/local-browser.ts";

interface Device {
  readonly name: "phone" | "desktop";
  readonly width: number;
  readonly height: number;
  readonly scale: number;
  readonly mobile: boolean;
}

const DEVICES: readonly Device[] = [
  { name: "phone", width: 390, height: 844, scale: 2, mobile: true },
  { name: "desktop", width: 1440, height: 900, scale: 1, mobile: false },
];
const THEMES = ["light", "dark"] as const;
/** Chrome cannot paint a texture taller than this. A taller page is cut here and said so. */
const MAX_HEIGHT = 16_000;
/** Screens in the order of the app's navigation. A fund page has no address of its own: it opens from the first fund link. */
const SCREENS: readonly {
  readonly name: string;
  readonly hash: string;
  readonly fund?: boolean;
}[] = [
  { name: "portfolio", hash: "#overview" },
  { name: "fund", hash: "#overview", fund: true },
  { name: "month-by-month", hash: "#months" },
  { name: "checkpoints", hash: "#checkpoints" },
  { name: "expenses", hash: "#expenses" },
  { name: "activity", hash: "#activity" },
  { name: "import", hash: "#import" },
  { name: "import-history", hash: "#history" },
  { name: "your-data", hash: "#connection" },
];
const HEADINGS: Readonly<Record<string, string | null>> = {
  portfolio: SCREEN_HEADINGS["overview"] ?? null,
  fund: null,
  "month-by-month": SCREEN_HEADINGS["months"] ?? null,
  checkpoints: SCREEN_HEADINGS["checkpoints"] ?? null,
  expenses: SCREEN_HEADINGS["expenses"] ?? null,
  activity: SCREEN_HEADINGS["activity"] ?? null,
  import: SCREEN_HEADINGS["import"] ?? null,
  "import-history": SCREEN_HEADINGS["history"] ?? null,
  "your-data": SCREEN_HEADINGS["connection"] ?? null,
};

const APP = resolve("dist/web");
const OUTPUT = resolve(process.env["SCREENS_OUT"] ?? "dist/screens");

const git = (...args: string[]): string =>
  execFileSync("git", args, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  }).trim();

console.log("Building the app, so the pictures show the current UI.");
execFileSync("npm", ["run", "build", "--silent"], { stdio: "inherit" });

const appDigest = treeDigest(readFiles(APP));
const revision = git("rev-parse", "HEAD");
const clean = git("status", "--porcelain") === "";
rmSync(OUTPUT, { recursive: true, force: true });
mkdirSync(OUTPUT, { recursive: true });

const written: string[] = [];
await withLocalBrowser(
  async ({ call, evaluate, waitFor, origin }) => {
    await call("Page.enable");
    await call("Page.addScriptToEvaluateOnNewDocument", { source: DEMO_START });
    for (const device of DEVICES) {
      for (const theme of THEMES) {
        await call("Emulation.setEmulatedMedia", {
          features: [
            { name: "prefers-color-scheme", value: theme },
            { name: "prefers-reduced-motion", value: "reduce" },
          ],
        });
        for (const screen of SCREENS) {
          await call("Emulation.setDeviceMetricsOverride", {
            width: device.width,
            height: device.height,
            deviceScaleFactor: device.scale,
            mobile: device.mobile,
          });
          // A new query on every load, so a move between two screens is a real page load and the demo starts afresh.
          const url = `${origin}/?demo=typical&shot=${String(written.length)}${screen.hash}`;
          await call("Page.navigate", { url });
          const heading = HEADINGS[screen.name] ?? null;
          await waitFor(
            async () => (await evaluate(screenArrived(url, screen.fund === true ? undefined : heading))) === true,
            `${screen.name} (${device.name}, ${theme})`,
          );
          if (screen.fund === true) {
            // A fund page is reached the way a person reaches it: through the first fund the demo lists.
            await evaluate("document.querySelector('a[href^=\"#fund/\"]')?.click()");
            await waitFor(
              async () =>
                (await evaluate(
                  "location.hash.startsWith('#fund/') && !!document.querySelector('#fund-chart-title')",
                )) === true,
              "the fund page",
            );
          }
          await evaluate("document.fonts.ready");
          await waitFor(async () => (await evaluate(MOTION_SETTLED)) === true, "an idle page");
          // The page is laid out at its full height, so a fixed sidebar and the top bar fill the picture instead of the first screen.
          const content = Number(await evaluate("Math.ceil(document.documentElement.scrollHeight)"));
          const height = Math.min(Math.max(content, device.height), MAX_HEIGHT);
          await call("Emulation.setDeviceMetricsOverride", {
            width: device.width,
            height,
            deviceScaleFactor: device.scale,
            mobile: device.mobile,
          });
          await new Promise((done) => setTimeout(done, WAIT.reflow));
          await evaluate("window.scrollTo(0,0)");
          const shot = await call("Page.captureScreenshot", {
            format: "png",
            fromSurface: true,
          });
          if (typeof shot["data"] !== "string") throw new Error("Chrome returned no screenshot.");
          const file = `${screen.name}-${device.name}-${theme}.png`;
          writeFileSync(join(OUTPUT, file), Buffer.from(shot["data"], "base64"));
          written.push(file);
          const note = content > MAX_HEIGHT ? ` (cut from ${String(content)}px)` : "";
          console.log(
            `Captured ${file}, ${String(device.width)}x${String(height)}px at ${String(device.scale)}x${note}.`,
          );
        }
      }
    }
  },
  Number(process.env["FOLIODASH_AUDIT_PORT"] ?? 4198),
);

writeFileSync(
  join(OUTPUT, "receipt.json"),
  `${JSON.stringify({ revision, workingTreeClean: clean, buildDigest: appDigest, images: written }, null, 2)}\n`,
);
console.log(
  `${String(written.length)} pictures in ${OUTPUT}${clean ? "" : " (the working tree has uncommitted changes; the receipt says so)"}.`,
);
