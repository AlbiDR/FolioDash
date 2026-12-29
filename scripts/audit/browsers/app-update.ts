// The built app's own copy on a device, on a local server that behaves like GitHub Pages (answers kept for ten minutes,
// old files gone after a deployment): it opens without a connection after the first visit and after an update, an
// update downloads only what changed, a deployment that is only half there is not saved, an ordinary reload opens the
// new version while a window left alone keeps the old one whole, and a saved version that cannot open is replaced by itself.
//   npm run audit:app-update [-- Chrome | "Safari engine"]
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import process from "node:process";
import { type BrowserContext, type Page, chromium, webkit } from "playwright";
import { OFFLINE_FILES, isListed, siteFiles, writeServiceWorker } from "../../../config/pwa.ts";
import { untilTrue } from "../../lib/audit-timing.ts";
import { DEMO_START, screenArrived } from "../../lib/demo-page.ts";
import { serveStaticSite } from "../../lib/static-site.ts";

const ENGINES = [
  { name: "Chrome", open: (profile: string) => chromium.launchPersistentContext(profile, { channel: "chrome" }) },
  { name: "Safari engine", open: (profile: string) => webkit.launchPersistentContext(profile) },
] as const;
const MANIFEST = "manifest.webmanifest";
const only = process.argv[2];
const engines = ENGINES.filter((engine) => only === undefined || engine.name === only);
assert.ok(engines.length > 0, `No engine is named ${String(only)}.`);

const work = mkdtempSync(join(tmpdir(), "foliodash-app-update-"));

/** Each release's commit, as its page names it. */
const COMMITS: Readonly<Record<string, string>> = { first: "1111111", second: "2222222", third: "3333333" };

/** A copy of the built app as a later release: another label, another name for its main stylesheet, other bytes in the manifest. */
async function release(name: string): Promise<string> {
  const folder = join(work, name);
  cpSync("dist/web", folder, { recursive: true });
  const style = siteFiles(folder).find((file) => /^assets\/index-.*\.css$/u.test(file)) ?? "";
  const next = `assets/index-${name}.css`;
  renameSync(join(folder, style), join(folder, next));
  for (const file of siteFiles(folder).filter((entry) => /\.(?:html|js)$/u.test(entry))) {
    const text = readFileSync(join(folder, file), "utf8");
    if (text.includes(style.slice("assets/".length)))
      writeFileSync(join(folder, file), text.replaceAll(style.slice("assets/".length), next.slice("assets/".length)));
  }
  writeFileSync(join(folder, MANIFEST), `${readFileSync(join(folder, MANIFEST), "utf8")}${" ".repeat(name.length)}`);
  const page = readFileSync(join(folder, "index.html"), "utf8");
  const labelled = page.replace(
    /(name="foliodash-build" content=")[^"]*/u,
    `$1${String(COMMITS[name])} - built 2026-12-26 10:00 UTC`,
  );
  assert.notEqual(labelled, page, "the page does not say which build it is");
  writeFileSync(join(folder, "index.html"), labelled);
  await writeServiceWorker(folder);
  return folder;
}

/** Puts a release where the server reads, as a deployment does: files the release does not have are gone. */
function deploy(folder: string, site: string): void {
  rmSync(site, { recursive: true, force: true });
  cpSync(folder, site, { recursive: true });
}

/**
 * Asks for the newest version and waits until the attempt has ended; says whether a new version is ready. The key makes
 * the page one that someone is using, which the app never replaces by itself.
 */
async function askForUpdate(page: Page): Promise<boolean> {
  await page.keyboard.press("Shift");
  return page.evaluate(async () => {
    const registration = await navigator.serviceWorker.getRegistration();
    await registration?.update();
    const installing = registration?.installing;
    if (installing)
      await new Promise<void>((ended) => {
        const look = (): void => {
          if (installing.state !== "installing") ended();
        };
        installing.addEventListener("statechange", look);
        look();
      });
    return installing?.state !== undefined && installing.state !== "redundant";
  });
}

const savedText = (page: Page, file: string): Promise<string | null> =>
  page.evaluate(async (name) => {
    // The copy made last belongs to the version in control; the ones before it are of replaced versions.
    const cache = await caches.open((await caches.keys()).at(-1) ?? "");
    return (await (await cache.match(name))?.text()) ?? null;
  }, file);

async function check(engine: (typeof ENGINES)[number], releases: readonly string[]): Promise<void> {
  const [first, second, third] = releases as [string, string, string];
  const site = join(work, `site-${String(ENGINES.indexOf(engine))}`);
  let online = true;
  let asked: string[] = [];
  deploy(first, site);
  const server = await serveStaticSite(site, {
    onRequest: (path) => {
      asked.push(path.slice(1));
      return online;
    },
  });
  const url = `${server.origin}/?demo=typical`;
  const context: BrowserContext = await engine.open(join(work, `profile-${String(ENGINES.indexOf(engine))}`));
  const shows = (page: Page, style: string): Promise<void> =>
    untilTrue(
      page,
      `${screenArrived(url, "Portfolio")} && !!document.querySelector('link[rel=stylesheet][href*="index-${style}.css"]')`,
    );
  /** A new window with no connection, as when the installed app is opened on a plane. */
  const opensOffline = async (style: string): Promise<void> => {
    online = false;
    const window = await context.newPage();
    await window.goto(url);
    await shows(window, style);
    await window.close();
    online = true;
  };
  try {
    await context.addInitScript(DEMO_START);
    const page = await context.newPage();
    await page.goto(url);
    await untilTrue(page, "navigator.serviceWorker.controller !== null");
    await shows(page, "first");
    for (const file of siteFiles(first).filter((entry) => !isListed(entry, OFFLINE_FILES)))
      assert.ok(
        !asked.includes(file),
        `${engine.name}: a first visit downloaded ${file}, which is not for offline use`,
      );
    for (const file of ["fonts/inter-latin.woff2", "assets/index-first.css"])
      assert.equal(
        asked.filter((path) => path === file).length,
        1,
        `${engine.name}: a first visit downloaded ${file} twice`,
      );
    await opensOffline("first");

    // Half of the new release: its page and code are there, and one server still gives the old manifest.
    deploy(second, site);
    cpSync(join(first, MANIFEST), join(site, MANIFEST));
    assert.equal(await askForUpdate(page), false, `${engine.name}: a half deployed version was saved`);
    await page.reload();
    await shows(page, "first");
    await opensOffline("first");
    // Any attempt those windows started has ended before the release is made whole.
    assert.equal(await askForUpdate(page), false, `${engine.name}: a half deployed version was saved`);

    // The whole release. The browser's own cache still holds the old manifest, for ten minutes.
    cpSync(join(second, MANIFEST), join(site, MANIFEST));
    asked = [];
    assert.equal(await askForUpdate(page), true, `${engine.name}: the new version was not saved`);
    const downloaded = [...new Set(asked)].filter((path) => path !== "sw.js").sort();
    const changed = siteFiles(second).filter(
      (file) =>
        !siteFiles(first).includes(file) || !readFileSync(join(first, file)).equals(readFileSync(join(second, file))),
    );
    for (const file of downloaded.filter((path) => path !== ""))
      assert.ok(changed.includes(file), `${engine.name}: the update downloaded ${file} again, which did not change`);
    // The window in use still runs the replaced version, whose files the host no longer has: they stay saved for it.
    await untilTrue(
      page,
      "navigator.serviceWorker.getRegistration().then((found) => found?.active?.state === 'activated')",
    );
    await shows(page, "first");
    assert.equal(
      await page.evaluate(async () => (await fetch("./assets/index-first.css", { cache: "reload" })).status),
      200,
      `${engine.name}: an open window lost a file of its own version`,
    );
    // An ordinary reload opens the new version at once. Until 2026-12-29 it could show an empty page.
    await page.reload();
    await shows(page, "second");
    // The version that arrived is named once, and in Your data for as long as it runs.
    await untilTrue(page, 'document.body.textContent.replace(/\\s+/g, " ").includes("Updated to 2222222")');
    await page.goto(`${url}#connection`);
    await untilTrue(page, 'document.querySelector("#main-content").textContent.includes("2222222")');
    await page.goto("about:blank");
    await page.goto(url);
    await shows(page, "second");
    assert.ok(
      !(await page.evaluate(() => document.body.textContent.includes("Updated to"))),
      `${engine.name}: the update was announced twice`,
    );
    assert.equal(
      await savedText(page, MANIFEST),
      readFileSync(join(second, MANIFEST), "utf8"),
      `${engine.name}: a stale manifest was saved`,
    );
    await opensOffline("second");

    // A saved version whose page names a file it does not have shows nothing, and is replaced without being asked.
    await page.evaluate(async () => {
      const name = (await caches.keys()).at(-1) ?? "";
      const cache = await caches.open(name);
      const broken = '<!doctype html><script type="module" src="./assets/index-gone.js"></script>';
      await cache.put(
        new URL("./", location.href).href.split("?")[0] ?? "",
        new Response(broken, { headers: { "content-type": "text/html" } }),
      );
    });
    await page.reload();
    await untilTrue(page, "document.querySelector('#app') === null");
    deploy(third, site);
    // The page is reloaded by the new version, which may end this question before it is answered.
    await askForUpdate(page).catch(() => undefined);
    await shows(page, "third");
    await opensOffline("third");
    console.log(
      `${engine.name}: opens offline after the first visit and after updates; an update downloaded ${String(downloaded.length)} of ${String(siteFiles(second).length)} files.`,
    );
  } finally {
    await context.close();
    server.close();
  }
}

try {
  const releases = await Promise.all(["first", "second", "third"].map(release));
  for (const engine of engines) await check(engine, releases);
} finally {
  rmSync(work, { recursive: true, force: true });
}
