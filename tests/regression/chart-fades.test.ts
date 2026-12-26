import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const sheet = readFileSync("src/interfaces/web/presentation/charts/charts.css", "utf8");
// The fill under a line is drawn by a component of its own, beside the plot's fades.
const shading = readFileSync("src/interfaces/web/presentation/charts/plot/area-shading.tsx", "utf8");
const fades = readFileSync("src/interfaces/web/presentation/charts/plot/chart-fades.tsx", "utf8");

describe("chart fades in every engine", () => {
  it("never masks an SVG shape with CSS, which WebKit does not draw", () => {
    // A CSS mask on the area left a flat slab in WebKit, and mask-type is not honoured everywhere. A fade is a gradient
    // on the fill or on the stroke, or an SVG mask of the chart's own.
    expect(sheet).not.toMatch(/mask-image/u);
    expect(sheet).not.toMatch(/mask-type/u);
  });

  it("fills the area from a gradient and an SVG mask defined with the chart", () => {
    expect(shading).toContain("`${props.id}-area-fade`");
    expect(shading).toContain("`${props.id}-area-shade`");
    expect(shading).toMatch(/fill: `url\(#\$\{fade\}\)`/u);
    // An attribute, which every engine draws on a shape, and never a style.
    expect(shading).toMatch(/<g mask=\{`url\(#\$\{picture\}\)`\}>/u);
  });

  it("draws the hatch as plain lines, not a rotated pattern, which Safari draws as a coarse moire", () => {
    expect(fades).not.toMatch(/<pattern/u);
    expect(fades).not.toMatch(/patternTransform/u);
    expect(fades).not.toMatch(/<mask/u);
  });
});
