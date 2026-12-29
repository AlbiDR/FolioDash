/** The rules for what the service worker may keep. Pure, so they can be tested without a browser. */

export const CACHE_PREFIX = "foliodash-shell-";

export const cacheNameFor = (build: string): string => `${CACHE_PREFIX}${build}`;

/** True for a cache this app made in an earlier version, which is cleared when a new version takes over. */
export const isOldCache = (name: string, current: string): boolean => name.startsWith(CACHE_PREFIX) && name !== current;

/**
 * Whether the worker answers a request at all. Only the app's own files, fetched with GET,
 * from inside its own folder. Everything else, above all Google's APIs and sign-in, goes
 * straight to the network and is never stored, so no financial data ever lands in a cache.
 */
export function shouldHandle(method: string, requestUrl: string, scopeUrl: string): boolean {
  if (method !== "GET") return false;
  const request = new URL(requestUrl);
  const scope = new URL(scopeUrl);
  if (request.origin !== scope.origin) return false;
  if (!request.pathname.startsWith(scope.pathname)) return false;
  // The host redirects a folder page to its trailing slash. Answering it here would keep the wrong
  // address, and the page's relative links would then point outside the app.
  if (STANDALONE_PAGES.some((page) => request.pathname === `${scope.pathname}${page.slice(0, -1)}`)) return false;
  return request.pathname !== `${scope.pathname}sw.js`;
}

/** Pages that are not the app, such as the privacy policy. A page load for one gets that page, not the app. */
const STANDALONE_PAGES = ["privacy/"] as const;

/** The cached HTML document for a known page, or null to let the browser fetch the URL directly. */
export function navigationCacheKey(requestUrl: string, scopeUrl: string): string | null {
  const request = new URL(requestUrl);
  const scope = new URL(scopeUrl);
  if (request.origin !== scope.origin || !request.pathname.startsWith(scope.pathname)) return null;
  const relative = request.pathname.slice(scope.pathname.length);
  if (relative === "" || relative === "index.html") return scope.href;
  for (const page of STANDALONE_PAGES) {
    if (relative === page || relative === `${page}index.html`) return new URL(`${page}index.html`, scope).href;
  }
  return null;
}

/** A page load (not a script, style or image request). */
export const isPageLoad = (mode: string): boolean => mode === "navigate";

/**
 * The built files a page document names (scripts, styles, preloads) that are missing from the saved list.
 * Empty means the page belongs to the same build as the list. A page left over in the browser's own cache or at
 * the host's edge from the previous deployment names files that no longer exist, and saving it would leave an app
 * that opens blank and, because the saved copy is answered first, stays blank.
 */
export function shellFilesMissing(html: string, files: readonly string[]): string[] {
  const known = new Set(files.map((file) => file.replace(/^\.\//, "")));
  const named = [...html.matchAll(/(?:href|src)="\.\/(assets\/[^"?#]+)"/g)].map((match) => match[1] ?? "");
  return named.filter((file) => !known.has(file));
}

/** The first 96 bits of a file's SHA-256. The build writes the same for every saved file (digestOf in config/pwa.ts). */
export async function fileDigest(bytes: ArrayBuffer): Promise<string> {
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return btoa(String.fromCharCode(...new Uint8Array(hash, 0, 12)));
}

/**
 * Whether a page document starts with this file: its script tag names it. Only a page that is just opening asks for
 * it, so nothing has been typed or opened there yet. The parts a page loads later are never named by the document.
 */
export function startsWith(html: string, fileUrl: string, scopeUrl: string): boolean {
  return [...html.matchAll(/<script[^>]*\ssrc="([^"]+)"/g)].some(
    (match) => new URL(match[1] ?? "", scopeUrl).href === fileUrl,
  );
}
