import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { withContentSecurityPolicy, contentSecurityPolicy } from "../../../config/content-security-policy";
import { tidyPage } from "../../../config/page";

const SOURCE = readFileSync("src/interfaces/web/index.html", "utf8");

/** What a browser reads: the tags with their attributes, and the text and scripts between them, without the spacing. */
const read = (html: string): string =>
  html
    .replace(/<!--[\s\S]*?-->/gu, "")
    .replace(/\s+/gu, " ")
    .replace(/ ?([<>]) ?/gu, "$1");

it("takes only comments and spacing out of the page", () => {
  const page = tidyPage(SOURCE);
  expect(SOURCE).toContain("<!--");
  expect(page).not.toContain("<!--");
  expect(page).not.toMatch(/^\s/mu);
  expect(read(page)).toBe(read(SOURCE));
});

it("leaves a page whose policy matches its script as it ships", () => {
  const page = withContentSecurityPolicy(tidyPage(SOURCE));
  expect(page).toContain(`content="${contentSecurityPolicy(page)}"`);
  // The other order would refuse the script: its fingerprint would be of the indented text.
  expect(tidyPage(withContentSecurityPolicy(SOURCE))).not.toContain(`content="${contentSecurityPolicy(page)}"`);
});
