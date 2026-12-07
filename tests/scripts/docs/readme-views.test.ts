import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CAPTURED, README_IMAGES, VIEWS, renderGallery, withGallery } from "../../../scripts/docs/readme-views.ts";

const readme = readFileSync("README.md", "utf8");

describe("README screenshot manifest", () => {
  it("keeps the generated README gallery in step with the manifest", () => {
    expect(withGallery(readme), "README gallery is out of date. Run npm run docs:readme and commit README.md.").toBe(
      readme,
    );
  });

  it("shows every captured view somewhere in the README", () => {
    for (const image of README_IMAGES)
      expect(readme.includes(`/readme/${image}`), `README does not show ${image}`).toBeTruthy();
  });

  it("does not link a README image that is never captured", () => {
    const linked = [...readme.matchAll(/FolioDash\/readme\/([\w-]+\.png)/gu)].map((match) => match[1]);
    for (const name of linked)
      expect(
        README_IMAGES.includes(name ?? ""),
        `README links ${String(name)}, which no capture produces`,
      ).toBeTruthy();
  });

  it("explains every skipped route and gives each capture a unique file", () => {
    for (const [name, entry] of Object.entries(VIEWS))
      if ("skip" in entry) expect(entry.skip.length > 20, `${name} needs a reason`).toBeTruthy();
    expect(new Set(README_IMAGES).size).toBe(README_IMAGES.length);
    expect(CAPTURED.length >= 2).toBeTruthy();
    expect(renderGallery().includes("readme-gallery:end")).toBeTruthy();
  });
});
