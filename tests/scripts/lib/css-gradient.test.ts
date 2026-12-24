import { describe, expect, it } from "vitest";
import { mixedColor, placeStops, readGradient, splitTop } from "../../../scripts/lib/css-gradient.ts";

const stop = (color: string, position: string | null = null) => ({ color, position });

describe("reading a CSS gradient", () => {
  it("reads the angle and the color space apart from the colors", () => {
    expect(readGradient("linear-gradient(173.8deg in oklch, rgb(19, 25, 53), rgb(22, 50, 127) 80%)")).toStrictEqual({
      kind: "linear",
      repeating: false,
      shape: "173.8deg",
      space: "oklch",
      stops: [stop("rgb(19, 25, 53)"), stop("rgb(22, 50, 127)", "80%")],
    });
    expect(readGradient("linear-gradient(in oklch, red, blue)")).toMatchObject({ shape: "", space: "oklch" });
    expect(readGradient("radial-gradient(at 0% 0% in oklch longer hue, red, blue)")).toMatchObject({
      shape: "at 0% 0%",
      space: "oklch longer hue",
    });
  });

  it("mixes old colors in sRGB and new ones in Oklab when the gradient does not say", () => {
    expect(readGradient("linear-gradient(rgb(1, 2, 3), rgba(4, 5, 6, 0.5))")?.space).toBe("srgb");
    expect(readGradient("linear-gradient(rgb(1, 2, 3), color(srgb 0 0 1 / 0.1))")?.space).toBe("oklab");
  });

  it("keeps both ends of a band and leaves a hint out, because a hint adds no color", () => {
    expect(readGradient("linear-gradient(red 10% 20%, 40%, blue 12px)")?.stops).toStrictEqual([
      stop("red", "10%"),
      stop("red", "20%"),
      stop("blue", "12px"),
    ]);
  });

  it("answers null for a picture, and tells a repeating or conic gradient", () => {
    expect(readGradient('url("card.png")')).toBeNull();
    expect(readGradient("repeating-linear-gradient(red, blue 4px)")?.repeating).toBe(true);
    expect(readGradient("conic-gradient(from 45deg, red, blue)")).toMatchObject({ kind: "conic", shape: "from 45deg" });
  });
});

describe("placing the stops", () => {
  it("shares the room between stops without a place and never steps back", () => {
    expect(placeStops([stop("a"), stop("b"), stop("c")], 100)).toStrictEqual([0, 0.5, 1]);
    expect(placeStops([stop("a", "20%"), stop("b"), stop("c", "10%"), stop("d")], 100)).toStrictEqual([
      0.2, 0.2, 0.2, 1,
    ]);
    expect(placeStops([stop("a"), stop("b", "25px"), stop("c")], 100)).toStrictEqual([0, 0.25, 1]);
  });
});

describe("the pieces", () => {
  it("splits only outside brackets and writes the browser's own mix", () => {
    expect(splitTop("rgba(1, 2, 3, 0.5) 0px, red", ",")).toStrictEqual(["rgba(1, 2, 3, 0.5) 0px", "red"]);
    expect(mixedColor("oklch", "red", "blue", 0.25)).toBe("color-mix(in oklch, red, blue 25%)");
  });
});
