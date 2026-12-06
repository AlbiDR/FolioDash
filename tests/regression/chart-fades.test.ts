import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const sheet = readFileSync("src/interfaces/web/presentation/charts/charts.css", "utf8");
// The series line and area are drawn by the plot's shape component, beside the fades it uses.
const parts = readFileSync("src/interfaces/web/presentation/charts/plot/series-shapes.tsx", "utf8");
const fades = readFileSync("src/interfaces/web/presentation/charts/plot/chart-fades.tsx", "utf8");

describe("chart fades in every engine", () => {
  it("never masks an SVG shape with CSS, which WebKit does not draw", () => {
    // A CSS mask on the area left a flat slab in WebKit, and mask-type is not honoured everywhere. A fade is a gradient
    // on the fill or on the stroke.
    expect(sheet).not.toMatch(/mask-image/u);
    expect(sheet).not.toMatch(/mask-type/u);
  });

  it("fills the area from a gradient defined with the chart", () => {
    expect(parts).toContain("AreaFade");
    expect(parts).toMatch(/fill: `url\(#\$\{props\.id\}-area-fade\)`/u);
  });

  it("draws the hatch as plain lines, not a rotated pattern, which Safari draws as a coarse moire", () => {
    expect(fades).not.toMatch(/<pattern/u);
    expect(fades).not.toMatch(/patternTransform/u);
    expect(fades).not.toMatch(/<mask/u);
  });
});
