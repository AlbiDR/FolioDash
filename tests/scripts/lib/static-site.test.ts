import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { serveStaticSite } from "../../../scripts/lib/static-site";

it("answers with the whole file when a deployment removes it right after it was asked for", async () => {
  const root = mkdtempSync(join(tmpdir(), "foliodash-static-site-"));
  const file = join(root, "sw.js");
  writeFileSync(file, "synthetic worker");
  const site = await serveStaticSite(root, {
    onRequest: () => {
      queueMicrotask(() => {
        rmSync(file, { force: true });
      });
      return true;
    },
  });
  try {
    expect(await (await fetch(`${site.origin}/sw.js`)).text()).toBe("synthetic worker");
    expect((await fetch(`${site.origin}/sw.js`)).status).toBe(404);
  } finally {
    site.close();
    rmSync(root, { recursive: true });
  }
});
