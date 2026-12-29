import { createHash } from "node:crypto";
import { readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import type { Plugin } from "vite";

function filesUnder(directory: string): string[] {
  return readdirSync(directory).flatMap((name) => {
    const path = join(directory, name);
    return statSync(path).isDirectory() ? filesUnder(path) : [path];
  });
}

/**
 * What the worker saves, so the installed app opens and works without a connection. `*` stands for the part of a name
 * that the build writes. Every built file is in exactly one of these two lists; scripts/verify/output/pwa.ts refuses a
 * file that is in neither or in both, so a new kind of file is a decision and never a default.
 */
export const OFFLINE_FILES = [
  "index.html",
  "assets/*.js",
  "assets/*.css",
  "fonts/inter-latin.woff2",
  "fonts/thousands-dot.ttf",
  "icons/apple-touch-icon.png",
  "icons/favicon-48.png",
  "icons/icon-192.png",
  "icons/icon-maskable-192.png",
  "icons/icon.svg",
  "manifest.webmanifest",
  "privacy/index.html",
] as const;

/**
 * What only link previews, search engines, installation or a reader of the font's license ask for, always with a
 * connection. The 512 pixel icons are read once, while the app is being installed; the system keeps its own copy.
 */
export const ONLINE_ONLY_FILES = [
  "fonts/inter-license.txt",
  "google9102f72497c75ed8.html",
  "icons/icon-512.png",
  "icons/icon-maskable-512.png",
  "llms.txt",
  "sitemap.xml",
  "social/preview.png",
  "social/preview.svg",
] as const;

/** Whether a list names this file. */
export function isListed(file: string, list: readonly string[]): boolean {
  return list.some((entry) => {
    const star = entry.indexOf("*");
    if (star < 0) return file === entry;
    const [before, after] = [entry.slice(0, star), entry.slice(star + 1)];
    const middle = file.slice(before.length, file.length - after.length);
    return file === `${before}${middle}${after}` && middle !== "" && !middle.includes("/");
  });
}

/** Every file the site is made of, by its path in the built folder. The worker itself is not one, nor is a file the system left there (.DS_Store). */
export function siteFiles(outDir: string): string[] {
  return filesUnder(outDir)
    .map((path) => relative(outDir, path).split("\\").join("/"))
    .filter((file) => file !== "sw.js" && !file.endsWith(".map") && !/(?:^|\/)\./u.test(file))
    .sort();
}

/** The first 96 bits of a file's SHA-256, written as the worker writes it (fileDigest in service-worker/cache-policy.ts). */
export const digestOf = (bytes: Uint8Array): string =>
  createHash("sha256").update(bytes).digest().subarray(0, 12).toString("base64");

/**
 * Bundles the service worker into a built folder, with the digest of every file it saves and a fingerprint of the whole
 * site. The fingerprint covers the files that are not saved too, and changes only when a file does, so an unchanged
 * site keeps its saved copy and a changed one replaces it.
 */
export async function writeServiceWorker(outDir: string): Promise<void> {
  const files = siteFiles(outDir);
  const hash = createHash("sha256");
  for (const file of files) hash.update(file).update(readFileSync(join(outDir, file)));
  const saved = files.filter((file) => isListed(file, OFFLINE_FILES));
  const result = await build({
    entryPoints: [fileURLToPath(new URL("../src/interfaces/web/service-worker/sw.ts", import.meta.url))],
    bundle: true,
    write: false,
    format: "iife",
    platform: "browser",
    target: "es2023",
    minify: true,
    legalComments: "none",
    logLevel: "error",
    define: {
      __PRECACHE__: JSON.stringify(
        Object.fromEntries(
          saved.map((file) => [file === "index.html" ? "./" : file, digestOf(readFileSync(join(outDir, file)))]),
        ),
      ),
      __BUILD__: JSON.stringify(hash.digest("hex").slice(0, 12)),
    },
  });
  writeFileSync(join(outDir, "sw.js"), result.outputFiles[0]?.text ?? "");
}

/** Writes the service worker once the app is built. */
export function serviceWorkerPlugin(): Plugin {
  return {
    name: "foliodash-service-worker",
    apply: "build",
    async writeBundle(options) {
      if (options.dir === undefined)
        throw new Error("The build has no output folder, so the service worker cannot be written.");
      await writeServiceWorker(options.dir);
    },
  };
}
