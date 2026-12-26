import { describe, expect, it } from "vitest";
import { readShape } from "../motion/line-shape";
import { areaShade, LAYER_LIGHT, SIDE_FADE, sideStops } from "./area-shade";

const FOOT = 200;
const area = (line: string, from: number, to: number): string =>
  `${line}L${String(to)},${String(FOOT)}L${String(from)},${String(FOOT)}Z`;
const shadeOf = (areas: readonly string[], unit = 1): NonNullable<ReturnType<typeof areaShade>> => {
  const shade = areaShade(areas, readShape(areas), FOOT, unit);
  if (shade === null) throw new Error("no shade");
  return shade;
};
/** The height of a layer's lower edge at the place nearest to `x`. */
const edgeAt = (layer: string, x: number): number => {
  const points = [...layer.matchAll(/L([\d.-]+),([\d.-]+)/gu)]
    .slice(0, -1)
    .map((found) => [Number(found[1]), Number(found[2])]);
  const near = points.toSorted((a, b) => Math.abs((a[0] ?? 0) - x) - Math.abs((b[0] ?? 0) - x))[0];
  return near?.[1] ?? Number.NaN;
};
// Flat and low, then steep: most of the chart lies under the low stretch.
const GROWTH = area("M0,180L300,180L400,20", 0, 400);

describe("areaShade", () => {
  it("has nothing to shade without a line", () => {
    expect(areaShade([], [], FOOT)).toBeNull();
    expect(areaShade([""], [], FOOT)).toBeNull();
  });

  it("colors a low stretch of the line, not only its highest part", () => {
    const { layers } = shadeOf([GROWTH]);
    const half = layers[LAYER_LIGHT.length / 2] ?? "";
    // Half the full strength reaches below the line where the line is low.
    expect(edgeAt(half, 150)).toBeGreaterThan(180);
  });

  it("lays every stronger layer inside the fainter one below it", () => {
    const { layers } = shadeOf([GROWTH]);
    for (const x of [0, 150, 300, 350, 400])
      layers.slice(1).forEach((layer, index) => {
        expect(edgeAt(layer, x)).toBeLessThanOrEqual(edgeAt(layers[index] ?? "", x) + 0.05);
      });
  });

  it("changes its depth gradually where the line jumps", () => {
    const { layers } = shadeOf([area("M0,60L200,60L200,160L400,160", 0, 400)]);
    const middle = layers[10] ?? "";
    const heights = Array.from({ length: 41 }, (_, index) => edgeAt(middle, index * 10));
    const steps = heights.slice(1).map((y, index) => Math.abs(y - (heights[index] ?? y)));
    expect(Math.max(...steps)).toBeLessThan(35);
  });

  it("goes on past the first and the last dot, level with them", () => {
    const { fills, start, end } = shadeOf([GROWTH]);
    expect([start, end]).toEqual([-8, 408]);
    expect(fills).toEqual([
      "M-8.00,200.00L-8.00,180.00L0,180L300,180L400,20L408.00,20.00L408.00,200.00L400,200L0,200Z",
    ]);
  });

  it("leaves a break in the line open, and the paths that wait empty while the drawing moves", () => {
    const runs = [area("M0,100L100,100", 0, 100), area("M200,100L300,100", 200, 300)];
    const { fills } = shadeOf(runs);
    expect(fills[0]).toMatch(/L100,200L0,200Z$/u);
    expect(fills[1]).toMatch(/^M200,100/u);
    expect(shadeOf([runs.join(""), ""]).fills[1]).toBe("");
  });

  it("measures its ends on the screen, not in a drawing stretched on its way", () => {
    expect(shadeOf([GROWTH], 0.5).start).toBe(-4);
  });
});

describe("sideStops", () => {
  it("fades in from nothing at both ends alike", () => {
    const stops = sideStops(0.2);
    expect(stops[0]).toEqual([0, 0]);
    expect(stops[SIDE_FADE.length - 1]).toEqual([0.2, 1]);
    expect(stops[stops.length - 1]).toEqual([1, 0]);
    expect(stops.map(([offset]) => offset)).toEqual(stops.map(([offset]) => offset).toSorted((a, b) => a - b));
  });
});
