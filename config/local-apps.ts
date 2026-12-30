import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import type { HtmlTagDescriptor, Plugin } from "vite";
import { MASTER, TILE_RADIUS, markSvg, renderMark } from "../scripts/artifacts/icon-mark.ts";
import { resample, toBytes } from "../scripts/artifacts/icon-raster.ts";
import { png } from "../scripts/artifacts/png-file.ts";

type Color = readonly [red: number, green: number, blue: number];

/** An app installed from this machine, told apart from the live one in the Dock. */
export interface LocalApp {
  readonly name: string;
  /** How much of the mark's color is kept: 1 is the live app's, 0 is gray. */
  readonly saturation: number;
}

/** The finished build on port 1234, in a muted blue. */
export const BETA: LocalApp = { name: "FolioDash Beta", saturation: 0.35 };
/** The source as it is being edited on port 12345, in gray. */
export const DEV: LocalApp = { name: "FolioDash Dev", saturation: 0 };

/** A color of the mark, channels from 0 to 255, moved toward the gray that looks as light (the weights of Rec. 709). */
function muted([red, green, blue]: Color, saturation: number): Color {
  const light = 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  const move = (channel: number): number => Math.round(light + (channel - light) * saturation);
  return [move(red), move(green), move(blue)];
}

/** Every new window of a local app starts in demo mode. Leaving it writes an empty word, which holds for that window. */
export const START_IN_DEMO = `try {
  if (sessionStorage.getItem("foliodash.demo-mode.v1") === null)
    sessionStorage.setItem("foliodash.demo-mode.v1", "settled");
} catch (error) {}`;

/** The app's own manifest under the other name. */
export function namedManifest(source: string, { name }: LocalApp): string {
  return JSON.stringify({ ...(JSON.parse(source) as Record<string, unknown>), name, short_name: name });
}

/** The page under the other name. It fails when the page no longer says where its name is. */
function namedPage(html: string, { name }: LocalApp): string {
  const named = html
    .replace(/<title>[^<]*<\/title>/u, `<title>${name}</title>`)
    .replace(/(name="apple-mobile-web-app-title"\s+content=")[^"]*/u, `$1${name}`);
  if (named.split(name).length !== 3) throw new Error("The page has no title or no installed name to change.");
  return named;
}

/** The page as a local app opens it: under its own name, and in demo mode before anything is drawn. */
export function localPage(html: string, app: LocalApp): { html: string; tags: HtmlTagDescriptor[] } {
  return { html: namedPage(html, app), tags: [{ tag: "script", children: START_IN_DEMO, injectTo: "head-prepend" }] };
}

/** The pixels in the app's colors, with the same opacity. */
export function recolored(pixels: Uint8Array, app: LocalApp): Uint8Array {
  const result = Uint8Array.from(pixels);
  for (let start = 0; start < pixels.length; start += 4) {
    const [red = 0, green = 0, blue = 0] = pixels.subarray(start, start + 3);
    result.set(muted([red, green, blue], app.saturation), start);
  }
  return result;
}

/** Every icon of the app: its size, and whether it fills the square for a system that cuts the shape itself. */
const ICONS: Readonly<Record<string, { readonly size: number; readonly square: boolean }>> = {
  "favicon-48.png": { size: 48, square: false },
  "icon-192.png": { size: 192, square: false },
  "icon-512.png": { size: 512, square: false },
  "icon-maskable-192.png": { size: 192, square: true },
  "icon-maskable-512.png": { size: 512, square: true },
  "apple-touch-icon.png": { size: 180, square: true },
};
export const ICON_FILES: readonly string[] = ["icon.svg", ...Object.keys(ICONS)];

/** The same mark in the app's colors, by the name the page asks for. `null` is not an icon of the app. */
export function localIcon(file: string, app: LocalApp): { readonly type: string; readonly bytes: Buffer } | null {
  if (file === "icon.svg") {
    const svg = markSvg().replace(
      /#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})\b/gu,
      (_hex, red: string, green: string, blue: string) =>
        `#${Buffer.from(muted([parseInt(red, 16), parseInt(green, 16), parseInt(blue, 16)], app.saturation)).toString("hex")}`,
    );
    return { type: "image/svg+xml", bytes: Buffer.from(svg) };
  }
  const icon = ICONS[file];
  if (icon === undefined) return null;
  const pixels = toBytes(resample(renderMark(icon.square ? 0 : TILE_RADIUS), MASTER, icon.size));
  return { type: "image/png", bytes: png(icon.size, recolored(pixels, app)) };
}

const MANIFEST = "manifest.webmanifest";

/** Gives the finished build its own name, icons and first screen. It goes before the service worker, which records every file as it ships. */
export function betaAppPlugin(): Plugin {
  return {
    name: "foliodash-beta-app",
    apply: "build",
    enforce: "pre",
    transformIndexHtml: { order: "pre", handler: (html) => localPage(html, BETA) },
    writeBundle: {
      order: "pre",
      handler({ dir }) {
        if (dir === undefined) throw new Error("The build has no output folder, so its icons cannot be written.");
        writeFileSync(join(dir, MANIFEST), namedManifest(readFileSync(join(dir, MANIFEST), "utf8"), BETA));
        for (const file of ICON_FILES) writeFileSync(join(dir, "icons", file), localIcon(file, BETA)?.bytes ?? "");
      },
    },
  };
}

/** Gives the development server its own name, icons and first screen. */
export function devAppPlugin(): Plugin {
  const manifest = fileURLToPath(new URL(`../src/interfaces/web/public/${MANIFEST}`, import.meta.url));
  const drawn = new Map<string, ReturnType<typeof localIcon>>();
  return {
    name: "foliodash-dev-app",
    apply: "serve",
    transformIndexHtml: { order: "pre", handler: (html) => localPage(html, DEV) },
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const path = request.url?.split("?")[0] ?? "";
        if (path === `/${MANIFEST}`) {
          response.setHeader("Content-Type", "application/manifest+json");
          response.end(namedManifest(readFileSync(manifest, "utf8"), DEV));
          return;
        }
        const file = path.startsWith("/icons/") ? path.slice("/icons/".length) : "";
        if (!drawn.has(file)) drawn.set(file, localIcon(file, DEV));
        const icon = drawn.get(file) ?? null;
        if (icon === null) {
          next();
          return;
        }
        response.setHeader("Content-Type", icon.type);
        response.end(icon.bytes);
      });
    },
  };
}
