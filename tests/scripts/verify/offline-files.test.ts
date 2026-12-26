import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, it } from "vitest";
import { OFFLINE_FILES, ONLINE_ONLY_FILES, digestOf, isListed, siteFiles } from "../../../config/pwa";
import { offlineListProblems } from "../../../scripts/verify/output/offline-files";
import { fileDigest } from "../../../src/interfaces/web/service-worker/cache-policy";

const LISTS = { offline: ["index.html", "assets/*.js", "assets/*.css"], onlineOnly: ["social/preview.png"] };
const BUILT = ["assets/index-a.css", "assets/index-a.js", "index.html", "social/preview.png"];
const PAGE =
  '<meta property="og:image" content="https://example.test/social/preview.png" /><script src="./assets/index-a.js">';
const problems = (built: readonly string[], readers: Record<string, string> = { "index.html": PAGE }, lists = LISTS) =>
  offlineListProblems(built, lists, readers);

const folders: string[] = [];
afterEach(() => {
  for (const folder of folders.splice(0)) rmSync(folder, { recursive: true });
});

it("accepts a site whose every file is in one list, with the banner named only by the social tags", () => {
  expect(problems(BUILT)).toEqual([]);
});

it("refuses a file in neither list, in both, or listed and not built", () => {
  expect(problems([...BUILT, "assets/photo-a.png"])).toEqual([
    expect.stringMatching(/^assets\/photo-a\.png is in neither/),
  ]);
  expect(problems(BUILT, {}, { ...LISTS, onlineOnly: ["social/preview.png", "index.html"] })).toEqual([
    expect.stringMatching(/^index\.html is in both/),
  ]);
  expect(problems(BUILT.slice(0, 3))).toEqual(["config/pwa.ts lists social/preview.png, which is not built"]);
});

it.each([
  ["index.html", '<link rel="icon" href="./social/preview.png">'],
  ["privacy/index.html", '<img src="../social/preview.png">'],
  ["assets/index-a.js", 'const picture="./social/preview.png"'],
  ["assets/index-a.css", ".a{background:url(../social/preview.png)}"],
])("refuses a file kept online only that %s needs", (reader, text) => {
  expect(problems(BUILT, { [reader]: text })).toEqual([
    `${reader} needs social/preview.png, which is not saved for offline use`,
  ]);
});

it("lets a star stand for a name in that folder only", () => {
  expect(isListed("assets/index-a.js", OFFLINE_FILES)).toBe(true);
  for (const file of ["assets/.js", "assets/deep/index-a.js", "assets/index-a.js.txt", "other/index-a.js"])
    expect(isListed(file, OFFLINE_FILES)).toBe(false);
});

it("saves an icon of each shape the installed app can show, and the page's own icons", () => {
  for (const icon of ["icon-192.png", "icon-maskable-192.png", "favicon-48.png", "icon.svg", "apple-touch-icon.png"])
    expect(isListed(`icons/${icon}`, OFFLINE_FILES)).toBe(true);
  expect(isListed("icons/icon-512.png", ONLINE_ONLY_FILES)).toBe(true);
});

it("leaves the worker and the files the system leaves behind out of the site", () => {
  const folder = mkdtempSync(join(tmpdir(), "foliodash-site-"));
  folders.push(folder);
  mkdirSync(join(folder, "icons"));
  for (const file of ["index.html", "sw.js", ".DS_Store", "icons/.DS_Store", "icons/icon.svg"])
    writeFileSync(join(folder, file), "synthetic");
  expect(siteFiles(folder)).toEqual(["icons/icon.svg", "index.html"]);
});

it("writes a digest as the worker reads it", async () => {
  const bytes = new TextEncoder().encode("synthetic file");
  expect(digestOf(bytes)).toMatch(/^[\w+/]{16}$/);
  expect(await fileDigest(bytes.buffer)).toBe(digestOf(bytes));
});
