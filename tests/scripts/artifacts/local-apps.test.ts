import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { runInNewContext } from "node:vm";
import { loadEnv } from "vite";
import { expect, it, vi } from "vitest";
import {
  BETA,
  DEV,
  ICON_FILES,
  START_IN_DEMO,
  localIcon,
  localPage,
  namedManifest,
  recolored,
} from "../../../config/local-apps";
import betaApp from "../../../config/vite.beta-app.config";
import acceptance from "../../../config/vite.acceptance.config";
import app from "../../../config/vite.config";
import devApp from "../../../config/vite.dev-app.config";
import { readDemoSituation, writeDemoSituation } from "../../../src/interfaces/web/app/demo/demo-situations";

const WEB = "src/interfaces/web";

it("keeps its port to itself and its Google records away from the ordinary spreadsheet", () => {
  expect(devApp).toMatchObject({
    define: { __SYNTHETIC_ACCEPTANCE__: "true" },
    server: { host: "localhost", port: 12345, strictPort: true },
  });
});

it("builds the beta app away from the live site, with the ordinary Google records", () => {
  expect(betaApp).toMatchObject({
    define: { __SYNTHETIC_ACCEPTANCE__: "false" },
    build: { outDir: resolve("dist/beta/web") },
    preview: { host: "localhost", port: 1234, strictPort: true },
  });
});

it("keeps this machine's private .env files out of the build that is checked and released", () => {
  expect(app).toMatchObject({ envDir: resolve("config") });
  expect(readdirSync("config").filter((file) => file.startsWith(".env"))).toEqual([]);
  // The release passes its client as a variable, which has to arrive.
  vi.stubEnv("VITE_GOOGLE_CLIENT_ID", "from-the-environment");
  expect(loadEnv("production", resolve("config"))).toMatchObject({ VITE_GOOGLE_CLIENT_ID: "from-the-environment" });
  vi.unstubAllEnvs();
  for (const own of [betaApp, acceptance]) expect(own).toMatchObject({ envDir: resolve(WEB) });
});

it.each([BETA, DEV])("changes only the name in the manifest and in the page: $name", (app) => {
  const manifest = readFileSync(`${WEB}/public/manifest.webmanifest`, "utf8");
  expect(JSON.parse(namedManifest(manifest, app))).toEqual({
    ...(JSON.parse(manifest) as object),
    name: app.name,
    short_name: app.name,
  });
  const { html: page, tags } = localPage(readFileSync(`${WEB}/index.html`, "utf8"), app);
  expect(page).toContain(`<title>${app.name}</title>`);
  expect(page.replace(/\s+/gu, " ")).toContain(`name="apple-mobile-web-app-title" content="${app.name}"`);
  expect(tags).toEqual([{ tag: "script", children: START_IN_DEMO, injectTo: "head-prepend" }]);
  expect(() => localPage("<title>FolioDash</title>", app)).toThrow("no installed name");
});

it("starts a new window in demo mode, and leaves a window that left it alone", () => {
  const kept = new Map<string, string>();
  const storage = {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
    removeItem: (key: string) => void kept.delete(key),
  };
  const openPage = (): void => void runInNewContext(START_IN_DEMO, { sessionStorage: storage });
  openPage();
  expect(readDemoSituation(() => storage)).toBe("settled");
  writeDemoSituation(() => storage, "offline");
  openPage();
  expect(readDemoSituation(() => storage)).toBe("offline");
  writeDemoSituation(() => storage, null);
  openPage();
  expect(readDemoSituation(() => storage)).toBeNull();
});

it("draws every icon of the app in colors of its own", () => {
  const blue = Uint8Array.of(44, 95, 242, 128);
  expect([...recolored(blue, DEV)]).toEqual([95, 95, 95, 128]);
  expect([...recolored(blue, BETA)]).toEqual([77, 95, 146, 128]);
  expect([...ICON_FILES].sort()).toEqual(
    readdirSync(`${WEB}/public/icons`)
      .filter((file) => !file.startsWith("."))
      .sort(),
  );
  for (const file of ICON_FILES) {
    const drawings = [BETA, DEV].map((app) => localIcon(file, app)?.bytes.toString("base64"));
    drawings.push(readFileSync(`${WEB}/public/icons/${file}`, "base64"));
    expect(new Set(drawings).size, file).toBe(3);
  }
  expect(localIcon("other.png", DEV)).toBeNull();
}, 60_000);
