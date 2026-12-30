// Serves a built single-page app on a free local port for the Playwright audits. Unknown paths fall back to
// index.html, and a path can never climb out of the served folder.

import { existsSync, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { createServer as createSocketServer } from "node:net";
import { extname, join, normalize } from "node:path";
import { ONE_BROWSER, takeCores } from "./machine/cpu-budget.ts";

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
  // Every audit that opens a browser itself comes through here first.
  await takeCores(ONE_BROWSER);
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
    // Read in the same turn it was found, so a deployment played by an audit cannot remove it in between.
    response.end(readFileSync(file));
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  const address = server.address();
  const origin = `http://127.0.0.1:${String(typeof address === "object" && address !== null ? address.port : 0)}`;
  return { origin, owns: (url) => url.startsWith(origin), close: () => server.close() };
}

/** A port nobody uses, handed out by the system, so any number of audits can run at the same time. */
export function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createSocketServer();
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      server.close(() => {
        if (typeof address === "object" && address !== null) resolve(address.port);
        else reject(new Error("The system gave no free port."));
      });
    });
  });
}
