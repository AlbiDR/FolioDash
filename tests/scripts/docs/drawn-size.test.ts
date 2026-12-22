import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { INTER_SIZE_ADJUST, drawnSize } from "../../../scripts/docs/svg/context.ts";

describe("text size in an exported SVG", () => {
  it("follows the size-adjust of the app's Inter face", () => {
    const css = readFileSync("src/interfaces/web/shared/tokens.css", "utf8");
    expect(Number(/size-adjust:\s*([0-9.]+)%/.exec(css)?.[1]) / 100).toBe(INTER_SIZE_ADJUST);
  });

  it("writes Inter at the size it is drawn and leaves other fonts alone", () => {
    expect(drawnSize('Inter, "Inter fallback", sans-serif', "14px")).toBe("13.58px");
    expect(drawnSize("ui-monospace, monospace", "14px")).toBe("14px");
  });
});
