// Serves a built single-page app on a free local port for the Playwright audits. Unknown paths fall back to
// index.html, and a path can never climb out of the served folder.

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

/** What an audit of updates needs: the site as GitHub Pages serves it, with every request seen. */
export interface HostedSite {
  /** Called with each requested path. False drops the connection, as with no network. */
  readonly onRequest: (path: string) => boolean;
}

/** With `hosted`, every answer may be kept for ten minutes and an unknown path is refused, as GitHub Pages does. */
export async function serveStaticSite(root: string, hosted?: HostedSite): Promise<StaticSite> {
  const server = createServer((request, response) => {
    const path = normalize(decodeURIComponent(new URL(request.url ?? "/", "http://x").pathname)).replace(
      /^(\.\.[/\\])+/u,
      "",
    );
    let file = join(root, path);
    if (hosted !== undefined) {
      if (!hosted.onRequest(path)) {
        request.socket.destroy();
        return;
      }
      response.setHeader("cache-control", "max-age=600");
      if (path !== "/" && !(file.startsWith(root) && existsSync(file))) {
        response.writeHead(404).end("Not found");
        return;
      }
    }
    if (!file.startsWith(root) || !existsSync(file) || statSync(file).isDirectory()) file = join(root, "index.html");
    response.setHeader("content-type", TYPES[extname(file)] ?? "application/octet-stream");
    createReadStream(file).pipe(response);
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  const address = server.address();
  const origin = `http://127.0.0.1:${String(typeof address === "object" && address !== null ? address.port : 0)}`;
  return { origin, owns: (url) => url.startsWith(origin), close: () => server.close() };
}
