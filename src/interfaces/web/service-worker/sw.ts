/// <reference lib="webworker" />
// The service worker: keeps the app's own files so it opens instantly and works offline.
// It never handles anything but those files (see cache-policy.ts), so Google's APIs and the
// person's data are never stored here. A new version takes over once it is saved whole, and a
// window keeps the version it opened with, files included, until it reloads: a page is never
// swapped under someone mid-import.

import {
  cacheNameFor,
  fileDigest,
  isOldCache,
  isPageLoad,
  navigationCacheKey,
  shellFilesMissing,
  shouldHandle,
  startsWith,
} from "./cache-policy";

declare const self: ServiceWorkerGlobalScope;
/** Replaced at build time (config/pwa.ts): the digest of every saved file by its path from here, and a fingerprint of the whole site. */
declare const __PRECACHE__: Readonly<Record<string, string>>;
declare const __BUILD__: string;

const CACHE = cacheNameFor(__BUILD__);
const scopeUrl = (): string => self.registration.scope;

/** How long a new version has to download. */
const SAVE_LIMIT_MILLISECONDS = 120_000;

/** The page, as the list and the caches name it. It is the one file that says which others belong to it. */
const PAGE = "./";

const matches = async (response: Response, digest: string): Promise<boolean> =>
  (await fileDigest(await response.clone().arrayBuffer())) === digest;

/** The copy an earlier version saved, if its bytes are the ones this version needs. */
async function savedBefore(url: string, digest: string): Promise<Response | null> {
  for (const name of await otherVersions()) {
    const saved = await (await caches.open(name)).match(url, { ignoreVary: true });
    if (saved !== undefined && (await matches(saved, digest))) return saved;
  }
  return null;
}

/**
 * One file of this version, proven by its digest wherever it comes from: the earlier version's saved copy, what the
 * browser still holds from showing the page, or the network. A name is never trusted, only the bytes. The page is
 * always asked of the network, because the host lets the browser keep one for ten minutes.
 *
 * Bytes from the network that do not match end the attempt. They come from a deployment that has not reached every
 * server of the host yet, or from something in between that answers for it, and a version saved from such a mixture
 * could open blank. The version in control stays, and the next check tries again.
 */
async function fileOfThisVersion(file: string, digest: string, signal: AbortSignal): Promise<Response> {
  const url = new URL(file, scopeUrl()).href;
  if (file !== PAGE) {
    const saved = await savedBefore(url, digest);
    if (saved !== null) return saved;
    const held = await fetch(new Request(url, { signal }));
    if (held.ok && (await matches(held, digest))) return held;
  }
  const fresh = await fetch(new Request(url, { cache: "reload", signal }));
  if (!fresh.ok) throw new Error(`The new version could not be saved: ${url} answered ${String(fresh.status)}.`);
  if (file === PAGE) {
    const missing = shellFilesMissing(await fresh.clone().text(), Object.keys(__PRECACHE__));
    if (missing.length > 0) throw new Error(`The page belongs to another version; missing ${missing.join(", ")}.`);
  }
  if (!(await matches(fresh, digest)))
    throw new Error(`The new version could not be saved: ${url} is another version.`);
  return fresh;
}

/**
 * Collects every file of this version, and saves them only once all are there. A file that never finishes ends the
 * attempt, since an installation under way keeps every later check waiting.
 *
 * Another version can take over at any moment, and it deletes every cache but its own. What is then put into a cache
 * opened earlier is lost without an error. So the cache is opened only when nothing is left to download, and looked at
 * again by its name afterwards: a version that is not all there ends the attempt.
 */
async function precache(): Promise<void> {
  const signal = AbortSignal.timeout(SAVE_LIMIT_MILLISECONDS);
  const files = await Promise.all(
    Object.entries(__PRECACHE__).map(
      async ([file, digest]) =>
        [new URL(file, scopeUrl()).href, await fileOfThisVersion(file, digest, signal)] as const,
    ),
  );
  try {
    const cache = await caches.open(CACHE);
    await Promise.all(files.map(([url, response]) => cache.put(url, response)));
    const kept = await (await caches.open(CACHE)).keys();
    if (kept.length < files.length) throw new Error("The new version was removed while it was being saved.");
  } catch (error) {
    // A half-saved cache must not outlive the failure: the next version would judge it a broken version in control.
    await caches.delete(CACHE);
    throw error;
  }
}

let savedAgain = false;

/**
 * Saves this version again when one of its files is gone: another version that took over just as this one finished
 * installing has deleted them. All files or none, proven as in the installation, and tried once each time the worker starts.
 * After a newer release it fails and changes nothing, and that release brings its own files.
 */
async function saveAgain(missing: string): Promise<void> {
  if (savedAgain || !Object.keys(__PRECACHE__).some((file) => new URL(file, scopeUrl()).href === missing)) return;
  savedAgain = true;
  await precache().catch(() => undefined);
}

/** The saved copies of other versions, oldest first: the browser lists caches in the order they were made. */
const otherVersions = async (): Promise<string[]> => (await caches.keys()).filter((name) => isOldCache(name, CACHE));

/**
 * How many replaced versions stay saved. A window keeps running the version it opened with, for as long as a review
 * lasts, and the host no longer has that version's files: deleting them at once left a page that was just opening empty.
 */
const REPLACED_VERSIONS_KEPT = 5;

async function deleteLongReplaced(): Promise<void> {
  const others = await otherVersions();
  await Promise.all(others.slice(0, -REPLACED_VERSIONS_KEPT).map((name) => caches.delete(name)));
}

/** Loads the page again. Given in place of the script a replaced version starts with. */
const loadAgain = (): Response =>
  new Response("location.reload();", { headers: { "content-type": "text/javascript", "cache-control": "no-store" } });

/**
 * A file that only a replaced version has, for a window still on that version. Where the page is only just opening, it
 * is sent to this version instead: nothing has been typed there yet. That needs this version's own page to be saved,
 * so the page that is loaded again is never the replaced one a second time.
 */
async function fromReplacedVersion(url: string, current: Cache): Promise<Response | null> {
  if (Object.keys(__PRECACHE__).some((file) => new URL(file, scopeUrl()).href === url)) return null;
  for (const name of await otherVersions()) {
    const cache = await caches.open(name);
    const saved = await cache.match(url, { ignoreVary: true });
    if (saved === undefined) continue;
    const page = await (await cache.match(scopeUrl(), { ignoreVary: true }))?.text();
    const opening = page !== undefined && startsWith(page, url, scopeUrl());
    return opening && (await current.match(scopeUrl(), { ignoreVary: true })) !== undefined ? loadAgain() : saved;
  }
  return null;
}

/**
 * Whether the saved version now in control is itself broken: its page names files its own cache lacks, which is
 * what an update saved from a stale page used to leave behind. Such a window shows nothing and cannot ask for the
 * fixed version, so nobody has anything to lose by replacing it.
 */
async function controllingShellIsBroken(): Promise<boolean> {
  const scope = scopeUrl();
  // The latest one: those before it were replaced already and say nothing about what the windows show now.
  const name = (await otherVersions()).at(-1);
  if (name === undefined) return false;
  const cache = await caches.open(name);
  const page = await cache.match(scope, { ignoreVary: true });
  if (page === undefined) return false;
  const saved = (await cache.keys()).map((request) => request.url.replace(scope, ""));
  return shellFilesMissing(await page.text(), saved).length > 0;
}

let replacedBrokenShell = false;

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      await precache();
      replacedBrokenShell = await controllingShellIsBroken();
      // Never left waiting: a waiting version takes over in the middle of the next reload, between the page and its
      // scripts, and that page stays empty. No open window is changed by this; it keeps its version until it reloads.
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("message", (event) => {
  if ((event.data as { readonly type?: unknown } | null)?.type === "skip-waiting") void self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    deleteLongReplaced()
      .then(() => self.clients.claim())
      .then(async () => {
        if (!replacedBrokenShell) return;
        // The windows that were blank show the fixed version now. This never waits for them: a page load is answered only
        // once this activation has ended, so each would wait for the other and the windows would stay blank.
        for (const client of await self.clients.matchAll({ type: "window" }))
          void client.navigate(client.url).catch(() => null);
      }),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (!shouldHandle(request.method, request.url, scopeUrl())) return;
  const cacheKey = isPageLoad(request.mode) ? navigationCacheKey(request.url, scopeUrl()) : request;
  if (cacheKey === null) return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      // The saved files are fixed per build, so a Vary header from the host must not stop a match.
      const cached = await cache.match(cacheKey, { ignoreVary: true });
      if (cached !== undefined) return cached;
      if (typeof cacheKey !== "string") {
        const replaced = await fromReplacedVersion(cacheKey.url, cache);
        if (replaced !== null) return replaced;
      }
      event.waitUntil(saveAgain(typeof cacheKey === "string" ? cacheKey : cacheKey.url));
      // What is fetched here is shown and not kept: only precache saves files, because only it proves them.
      try {
        return await fetch(request);
      } catch {
        return Response.error();
      }
    })(),
  );
});
