import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  contentSecurityPolicy,
  inlineScripts,
  withContentSecurityPolicy,
} from "../../../config/content-security-policy";

const PAGE = `<head><meta charset="utf-8" /><script>go()</script><script type="module" src="./a.js"></script></head>`;

const sourcesOf = (policy: string, directive: string): string[] =>
  policy
    .split("; ")
    .find((entry) => entry.startsWith(`${directive} `))
    ?.split(" ")
    .slice(1) ?? [];

describe("the Content Security Policy", () => {
  const policy = contentSecurityPolicy(PAGE);

  // The whole policy, word for word: an entry added, loosened or lost has to be changed here on purpose as well.
  it("is exactly this", () => {
    const hash = createHash("sha256").update("go()").digest("base64");
    expect(policy.split("; ")).toEqual([
      "default-src 'none'",
      `script-src 'self' https://accounts.google.com/gsi/client 'sha256-${hash}'`,
      "style-src 'self'",
      "img-src 'self' data:",
      "font-src 'self'",
      "manifest-src 'self'",
      "worker-src 'self'",
      "connect-src 'self' https://sheets.googleapis.com/v4/ https://www.googleapis.com/drive/v3/ https://accounts.google.com/gsi/ https://oauth2.googleapis.com/revoke",
      "frame-src https://accounts.google.com/gsi/",
      "base-uri 'none'",
      "form-action 'none'",
    ]);
  });

  it("names the page's own inline script by fingerprint, and only that one", () => {
    expect(inlineScripts(PAGE)).toEqual(["go()"]);
    const hash = createHash("sha256").update("go()").digest("base64");
    expect(sourcesOf(policy, "script-src")).toContain(`'sha256-${hash}'`);
    expect(contentSecurityPolicy(PAGE.replace("go()", "stop()"))).not.toContain(hash);
  });

  it("comes before everything it governs, and refuses a page it cannot be placed in", () => {
    const page = withContentSecurityPolicy(PAGE);
    expect(page.indexOf("Content-Security-Policy")).toBeLessThan(page.indexOf("<script"));
    expect(() => withContentSecurityPolicy("<head></head>")).toThrow("charset");
  });

  it("covers every Google address the adapters ask, and none that only a spreadsheet formula fetches", () => {
    const adapters = "src/adapters";
    const code = readdirSync(adapters, { recursive: true, encoding: "utf8" })
      .filter((file) => file.endsWith(".ts") && !file.endsWith(".test.ts"))
      .map((file) => readFileSync(join(adapters, file), "utf8"));
    // Google's servers fetch these for a formula in the market prices file. The page itself must not be able to.
    const formula = /IMPORTDATA\("(https:\/\/[^"]+)"/gu;
    const fetched = code.flatMap((text) => [...text.matchAll(formula)]).map((match) => match[1] ?? "");
    expect(fetched.map((address) => new URL(address).host).sort()).toEqual([
      "data-api.ecb.europa.eu",
      // The prices of a fund, and what the key allows in a day.
      "eodhd.com",
      "eodhd.com",
    ]);
    for (const address of fetched) expect(policy).not.toContain(new URL(address).host);
    const asked = code
      .flatMap((text) => [...text.replaceAll(formula, "").matchAll(/"(https:\/\/[^"]+)"/gu)])
      .map((match) => match[1] ?? "")
      // The name of the permission, which is written like an address but never asked.
      .filter((address) => !address.startsWith("https://www.googleapis.com/auth/"));
    expect(asked.length).toBeGreaterThanOrEqual(4);
    const allowed = [...sourcesOf(policy, "connect-src"), ...sourcesOf(policy, "script-src")];
    for (const address of asked)
      expect(
        allowed.some((source) => (source.endsWith("/") ? address.startsWith(source) : address === source)),
        address,
      ).toBe(true);
  });
});
