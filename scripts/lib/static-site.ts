// Serves a built single-page app on a free local port for the Playwright audits. Unknown paths fall back to
// index.html, as the hosted site does, and a path can never climb out of the served folder.

import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize } from "node:path";

const TYPES: Readonly<Record<string, string>> = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".webmanifest": "application/manifest+json",
  ".txt": "text/plain",
};

export interface StaticSite {
  /** The site's origin, such as `http://127.0.0.1:53124`. */
  readonly origin: string;
  /** Whether a request URL belongs to this site, so an audit can block every other request. */
  readonly owns: (url: string) => boolean;
  readonly close: () => void;
}

export async function serveStaticSite(root: string): Promise<StaticSite> {
  const server = createServer((request, response) => {
    const path = normalize(decodeURIComponent(new URL(request.url ?? "/", "http://x").pathname)).replace(
      /^(\.\.[/\\])+/u,
      "",
    );
    let file = join(root, path);
    if (!file.startsWith(root) || !existsSync(file) || statSync(file).isDirectory()) file = join(root, "index.html");
    response.setHeader("content-type", TYPES[extname(file)] ?? "application/octet-stream");
    createReadStream(file).pipe(response);
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  const address = server.address();
  const origin = `http://127.0.0.1:${String(typeof address === "object" && address !== null ? address.port : 0)}`;
  return { origin, owns: (url) => url.startsWith(origin), close: () => server.close() };
}
