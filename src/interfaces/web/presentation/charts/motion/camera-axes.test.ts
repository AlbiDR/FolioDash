import { describe, expect, it } from "vitest";
import { opacityAlong, tickFrames } from "./camera-axes";
import { type ChartView, cameraViews, mapTo } from "./geometry-morph";

const plot = { left: 10, top: 10, width: 300, height: 100 };
const long: ChartView = { time: [0, 1000], value: [0, 500], plot };
const short: ChartView = { time: [950, 1000], value: [400, 450], plot };
const views = cameraViews(long, short);

describe("tickFrames", () => {
  it("gives a tick of the new drawing no offset at the end, and the place the old view puts it at the start", () => {
    const frames = tickFrames(views, short, 60, "y", null);
    expect(frames).toHaveLength(views.length);
    expect(frames.at(-1)?.transform).toBe("translate(0px, 0.000px)");
    const start = mapTo(short, long);
    expect(frames[0]?.transform).toBe(`translate(0px, ${(start.scaleY * 60 + start.translateY - 60).toFixed(3)}px)`);
  });

  it("moves date labels along x and value labels along y, never both", () => {
    expect(tickFrames(views, short, 120, "x", null)[0]?.transform).toMatch(/^translate\(-?[\d.]+px, 0px\)$/);
    expect(tickFrames(views, short, 120, "y", null)[0]?.transform).toMatch(/^translate\(0px, -?[\d.]+px\)$/);
  });

  it("keeps a tick that exists on both sides opaque, with no opacity keyframe", () => {
    for (const frame of tickFrames(views, short, 60, "y", null)) expect(frame.opacity).toBeUndefined();
  });

  it("fades an old tick out and a new one in, each whole at its own end", () => {
    const leaving = tickFrames(views, long, 60, "y", "leaving");
    const arriving = tickFrames(views, short, 60, "y", "arriving");
    expect(leaving[0]?.opacity).toBe("1");
    expect(leaving.at(-1)?.opacity).toBe("0");
    expect(arriving[0]?.opacity).toBe("0");
    expect(arriving.at(-1)?.opacity).toBe("1");
  });

  it("starts an old tick at its home, since the old drawing is the first view", () => {
    expect(tickFrames(views, long, 60, "y", "leaving")[0]?.transform).toBe("translate(0px, 0.000px)");
  });

  it("fades on from the opacity a tick is drawn at", () => {
    const leaving = tickFrames(views, long, 60, "y", "leaving", 0.3);
    const arriving = tickFrames(views, short, 60, "y", "arriving", 0.3);
    expect(leaving[0]?.opacity).toBe("0.3");
    expect(leaving.at(-1)?.opacity).toBe("0");
    expect(arriving[0]?.opacity).toBe("0.3");
    expect(arriving.at(-1)?.opacity).toBe("1");
  });
});

describe("opacityAlong", () => {
  it("reads the opacity between two keyframes as the browser draws it", () => {
    const frames = [{ opacity: "1" }, { opacity: "0.5" }, { opacity: "0" }];
    expect([0, 0.25, 0.5, 1].map((progress) => opacityAlong(frames, progress))).toEqual([1, 0.75, 0.5, 0]);
  });

  it("takes a tick without opacity keyframes as whole", () => {
    expect(opacityAlong(tickFrames(views, short, 60, "y", null), 0.4)).toBe(1);
  });
});
