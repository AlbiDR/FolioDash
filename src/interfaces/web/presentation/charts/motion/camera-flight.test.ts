import { describe, expect, it } from "vitest";
import { cameraFrames, clipRect, crossFade } from "./camera-flight";
import { type ChartView, cameraViews } from "./geometry-morph";

const plot = { left: 10, top: 10, width: 300, height: 100 };
const long: ChartView = { time: [0, 1000], value: [0, 500], plot };
const short: ChartView = { time: [950, 1000], value: [400, 450], plot };

describe("crossFade", () => {
  it("starts on the old drawing alone and ends on the new one alone", () => {
    expect(crossFade(0)).toEqual({ arriving: 0, leaving: 1 });
    expect(crossFade(1)).toEqual({ arriving: 1, leaving: 0 });
  });

  it("keeps the leading drawing whole until the last stretch, so the chart never dims mid-move", () => {
    for (const progress of [0.1, 0.25, 0.5, 0.9, 0.998])
      expect(crossFade(progress)).toEqual({ arriving: 0, leaving: 1 });
    for (const progress of [0.9995, 0.9998]) {
      const { arriving, leaving } = crossFade(progress);
      expect(arriving).toBeGreaterThan(0);
      expect(arriving + leaving).toBeCloseTo(1, 9);
    }
  });
});

describe("cameraFrames", () => {
  const views = cameraViews(long, short);

  it("gives one keyframe per view, the last of the drawn view being the identity", () => {
    const frames = cameraFrames(views, short, "arriving");
    // One keyframe per view, and one more where the fade begins.
    expect(frames).toHaveLength(views.length + 1);
    expect(frames.at(-1)?.transform).toBe("matrix(1.000000, 0.000000, 0.000000, 1.000000, 0.000000, 0.000000)");
    expect(frames[0]?.opacity).toBe("0");
    expect(frames.at(-1)?.opacity).toBe("1");
  });

  it("carries the scale the marks must cancel to stay round, equal to the layer's own", () => {
    const frames = cameraFrames(views, short, null);
    const first = frames[0];
    const x = Number(first?.["--camera-x"]);
    const y = Number(first?.["--camera-y"]);
    expect(first?.transform).toContain(`matrix(${x.toFixed(6)}, 0.000000, 0.000000, ${y.toFixed(6)}`);
    expect(x).toBeLessThan(1);
    expect(first).not.toHaveProperty("opacity");
  });

  it("fades the old drawing out as the camera arrives", () => {
    const frames = cameraFrames(views, long, "leaving");
    expect(frames[0]?.opacity).toBe("1");
    expect(frames.at(-1)?.opacity).toBe("0");
  });
});

describe("clipRect", () => {
  it("pads the plot only above and to the right, so nothing shows past the left or bottom axis", () => {
    const clip = clipRect(plot, 10);
    expect(clip).toEqual({ x: 10, y: 0, width: 310, height: 110 });
    expect(clip.x).toBe(plot.left);
    expect(clip.y + clip.height).toBe(plot.top + plot.height);
  });
});
