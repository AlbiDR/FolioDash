import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { inChartFrame } from "./chart-frame";

describe("inChartFrame", () => {
  let frames: FrameRequestCallback[] = [];
  const nextFrame = (): void => {
    const due = frames;
    frames = [];
    for (const callback of due) callback(0);
  };
  beforeEach(() => {
    frames = [];
    vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => frames.push(callback));
    vi.stubGlobal("cancelAnimationFrame", (id: number) => {
      frames.splice(id - 1, 1);
    });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("runs every chart's reads before any chart's writes, in one frame", () => {
    const order: string[] = [];
    for (const chart of ["a", "b", "c"]) {
      inChartFrame(() => {
        order.push(`read ${chart}`);
        return () => order.push(`write ${chart}`);
      });
    }
    expect(frames).toHaveLength(1);
    nextFrame();
    expect(order).toEqual(["read a", "read b", "read c", "write a", "write b", "write c"]);
  });

  it("runs a job asked for twice before the frame only once", () => {
    const job = vi.fn(() => undefined);
    inChartFrame(job);
    inChartFrame(job);
    nextFrame();
    expect(job).toHaveBeenCalledTimes(1);
  });

  it("drops a cancelled job, and the frame when nothing is left", () => {
    const job = vi.fn(() => undefined);
    const cancel = inChartFrame(job);
    cancel();
    expect(frames).toHaveLength(0);
    nextFrame();
    expect(job).not.toHaveBeenCalled();
  });

  it("puts a job asked for during a frame into the next one", () => {
    const later = vi.fn(() => undefined);
    inChartFrame(() => {
      inChartFrame(later);
      return undefined;
    });
    nextFrame();
    expect(later).not.toHaveBeenCalled();
    nextFrame();
    expect(later).toHaveBeenCalledTimes(1);
  });
});
