import { describe, expect, it } from "vitest";
import { drawnShadows, drawsNothing, drawsOutline } from "../../../scripts/lib/drawn-edges.ts";

describe("edges that can be seen", () => {
  it("knows every way a browser writes a color without alpha", () => {
    const clear = ["transparent", "rgba(0, 0, 0, 0)", "color(srgb 1 1 1 / 0)", "oklch(0.5 0.1 20 / 0%)"];
    for (const color of [...clear, "color(srgb 0 0 0 / none)"]) expect(drawsNothing(color)).toBe(true);
    for (const color of ["rgb(0, 0, 0)", "rgba(0, 0, 0, 0.05)", "color(srgb 0 0 0)", "color(srgb 1 1 1 / 0.02)"])
      expect(drawsNothing(color)).toBe(false);
  });

  it("does not take a transparent, missing or zero-wide outline for one", () => {
    const outline = { color: "rgb(36, 86, 207)", style: "solid", width: "2px" };
    expect(drawsOutline(outline)).toBe(true);
    expect(drawsOutline({ ...outline, color: "rgba(0, 0, 0, 0)" })).toBe(false);
    expect(drawsOutline({ ...outline, style: "none" })).toBe(false);
    expect(drawsOutline({ ...outline, width: "0px" })).toBe(false);
  });

  it("leaves out the shadow layers that draw nothing and measures the others", () => {
    const shadow = "rgb(1, 2, 3) 0px 8px 16px -4px, rgba(0, 0, 0, 0) 0px 24px 48px 0px, red 0px 0px 0px 2px inset";
    expect(drawnShadows(shadow)).toStrictEqual([
      { text: "rgb(1, 2, 3) 0px 8px 16px -4px", color: "rgb(1, 2, 3)", inset: false, x: 0, y: 8, blur: 16, spread: -4 },
      { text: "red 0px 0px 0px 2px inset", color: "red", inset: true, x: 0, y: 0, blur: 0, spread: 2 },
    ]);
    expect(drawnShadows("none")).toStrictEqual([]);
    expect(drawnShadows("rgb(1, 2, 3) 0px 0px 0px 0px")).toStrictEqual([]);
  });
});
