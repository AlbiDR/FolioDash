import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createMotion } from "./animate";
import { createEdgeMotion, type EdgePath } from "./edge-motion";

/** An element as the primitive sees it: a style, and an `animate` that records what it is asked to play. */
function makePart() {
  const played: { clock: FakeClock; frames: Keyframe[] }[] = [];
  const element = {
    style: {} as Record<string, string>,
    animate: (frames: Keyframe[]) => {
      const clock = new FakeClock();
      played.push({ clock, frames });
      return clock;
    },
  };
  return { element: element as unknown as HTMLElement, style: element.style, played };
}

class FakeClock {
  currentTime = 0;
  startTime: number | null = null;
  timeline = { currentTime: 1000 };
  playState = "running";
  land: () => void = () => undefined;
  readonly finished = new Promise<void>((resolve) => {
    this.land = resolve;
  });
  cancel(): void {
    this.playState = "idle";
  }
}

/** A surface with four edges, each on its own steady way. */
type Box = readonly [left: number, right: number, top: number, bottom: number];
const at = ([left, right, top, bottom]: Box) => ({ inset: [top, right, bottom, left].join(" ") });
const steady = (from: number, goal: number, time: number): EdgePath => ({
  time,
  at: (now) => [from + ((goal - from) * now) / time, (goal - from) / time],
});
const HERE: Box = [100, 200, 10, 30];
const THERE: Box = [0, 400, 0, 90];
const PATHS = [steady(100, 0, 80), steady(200, 400, 160), steady(10, 0, 80), steady(30, 90, 160)] as const;

function surface(reduced = false) {
  const part = makePart();
  const landed = vi.fn();
  const edges = createEdgeMotion<Box>(
    [{ element: part.element, at }],
    landed,
    createMotion(() => reduced),
  );
  return { ...part, landed, edges };
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

it("has no place until it is put somewhere, and none after it is stopped", () => {
  const { edges, landed, played, style } = surface();
  expect(edges.now()).toBeNull();
  edges.put(HERE);
  expect(edges.now()).toEqual(HERE.map((place) => [place, 0]));
  expect(style["inset"]).toBe("10 200 30 100");
  expect(landed).toHaveBeenCalledTimes(1);
  edges.to(THERE, PATHS);
  edges.stop();
  expect(played[0]?.clock.playState).toBe("idle");
  expect(edges.moving()).toBe(false);
  expect(edges.now()).toBeNull();
  expect(landed).toHaveBeenCalledTimes(1);
});

it("sends every edge along its own path and rests at the goal", async () => {
  const { edges, landed, played, style } = surface();
  edges.put(HERE);
  edges.to(THERE, PATHS);
  const { clock, frames } = played[0] ?? { clock: new FakeClock(), frames: [] };
  expect(frames.at(0)).toEqual(at(HERE));
  expect(frames.at(-1)).toEqual(at(THERE));
  expect(style["inset"]).toBe("0 400 90 0");
  clock.currentTime = 100;
  expect(edges.now()).toEqual([
    [0, 0],
    [325, 1.25],
    [0, 0],
    [67.5, 0.375],
  ]);
  expect(edges.moving()).toBe(true);
  clock.land();
  await clock.finished;
  expect(edges.moving()).toBe(false);
  expect(landed).toHaveBeenCalledTimes(2);
});

it("goes on from the moment it is turned, and the movement it replaces never lands", async () => {
  const { edges, landed, played } = surface();
  edges.put(HERE);
  edges.to(THERE, PATHS);
  const first = played[0]?.clock ?? new FakeClock();
  expect(first.startTime).toBeNull();
  first.currentTime = 40;
  edges.to(HERE, PATHS);
  expect(first.playState).toBe("idle");
  expect(played[1]?.clock.startTime).toBe(1000);
  first.land();
  await first.finished;
  expect(edges.moving()).toBe(true);
  expect(landed).toHaveBeenCalledTimes(1);
});

it("takes its place at once under reduced motion", () => {
  const { edges, landed, played, style } = surface(true);
  edges.put(HERE);
  edges.to(THERE, PATHS);
  expect(played).toHaveLength(0);
  expect(edges.moving()).toBe(false);
  expect(style["inset"]).toBe("0 400 90 0");
  expect(landed).toHaveBeenCalledTimes(2);
});
