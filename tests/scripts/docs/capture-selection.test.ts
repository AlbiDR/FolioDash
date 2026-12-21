import { describe, expect, it } from "vitest";
import { parseSelection } from "../../../scripts/docs/export-pair.ts";

describe("parseSelection", () => {
  it("reads a style and leaves the other arguments alone", () => {
    const selection = parseSelection("capture:svg", ["all", "pair", "pair", "--style=live"]);
    expect(selection.style).toBe("live");
    expect(selection.groups).toHaveLength(1);
    expect(selection.screens.length).toBeGreaterThan(1);
  });

  it("has no style unless one is given", () => {
    expect(parseSelection("capture:svg", ["portfolio"]).style).toBeUndefined();
  });

  it("refuses a style that would give two files one name", () => {
    expect(() => parseSelection("capture:svg", ["all", "pair", "all", "--style=live"])).toThrow(/one group/u);
  });

  it("refuses a style that is not a plain name", () => {
    expect(() => parseSelection("capture:svg", ["all", "pair", "pair", "--style=Live Now"])).toThrow(/lower case/u);
  });
});
