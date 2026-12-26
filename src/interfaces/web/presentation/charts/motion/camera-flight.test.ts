import { describe, expect, it } from "vitest";
import { cameraFrames, clipRect } from "./camera-flight";
import { type ChartView, cameraViews } from "./geometry-morph";

const plot = { left: 10, top: 10, width: 300, height: 100 };
const long: ChartView = { time: [0, 1000], value: [0, 500], plot };
const short: ChartView = { time: [950, 1000], value: [400, 450], plot };

describe("cameraFrames", () => {
  const views = cameraViews(long, short);

  it("gives one keyframe per view, the last of the drawn view being the identity", () => {
    const frames = cameraFrames(views, short);
    expect(frames).toHaveLength(views.length);
    expect(frames.at(-1)?.transform).toBe("matrix(1.000000, 0.000000, 0.000000, 1.000000, 0.000000, 0.000000)");
  });

  it("carries the scale the marks must cancel to stay round, equal to the layer's own", () => {
    const frames = cameraFrames(views, short);
    const first = frames[0];
    const x = Number(first?.["--camera-x"]);
    const y = Number(first?.["--camera-y"]);
    expect(first?.transform).toContain(`matrix(${x.toFixed(6)}, 0.000000, 0.000000, ${y.toFixed(6)}`);
    expect(x).toBeLessThan(1);
    expect(first).not.toHaveProperty("opacity");
  });

  it("never fades a drawing, so no moment hands one over to another", () => {
    for (const drawing of [long, short])
      for (const frame of cameraFrames(views, drawing)) expect(frame).not.toHaveProperty("opacity");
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
