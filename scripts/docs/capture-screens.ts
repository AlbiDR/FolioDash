// Captures every screen of the built app as a whole page, on the synthetic demo, at phone and desktop width in light and dark.
// `npm run capture:screens` builds first, so a picture can never show an older UI than the working tree, and writes the PNGs
// and a receipt (git revision, whether the tree was clean, digest of the build) to dist/screens, or to the folder in
// SCREENS_OUT. Unlike the README capture these pictures keep the sidebar, the top bar and the page background.
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import process from "node:process";
import { readFiles, treeDigest } from "../artifacts/pages.ts";
import { withLocalBrowser } from "../lib/local-browser.ts";
import {
  buildApp,
  DEVICES,
  MAX_HEIGHT,
  openScreen,
  prepareBrowser,
  SCREENS,
  screenshot,
  THEMES,
} from "./screen-page.ts";

const APP = resolve("dist/web");
const OUTPUT = resolve(process.env["SCREENS_OUT"] ?? "dist/screens");

const git = (...args: string[]): string =>
  execFileSync("git", args, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  }).trim();

buildApp();

const appDigest = treeDigest(readFiles(APP));
const revision = git("rev-parse", "HEAD");
const clean = git("status", "--porcelain") === "";
rmSync(OUTPUT, { recursive: true, force: true });
mkdirSync(OUTPUT, { recursive: true });

const written: string[] = [];
await withLocalBrowser(
  async (browser) => {
    await prepareBrowser(browser);
    for (const device of DEVICES) {
      for (const theme of THEMES) {
        for (const screen of SCREENS) {
          const { height, content } = await openScreen(browser, screen, device, theme, written.length);
          const file = `${screen.name}-${device.name}-${theme}.png`;
          writeFileSync(join(OUTPUT, file), Buffer.from(await screenshot(browser), "base64"));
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
