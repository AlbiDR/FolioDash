import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createNavMarker } from "./nav-marker";

const TIMES: Record<string, string> = {
  "--time-place": "340ms",
  "--time-place-front": "190ms",
  "--time-place-hold": "80ms",
};
const HEIGHT = 48;
const PITCH = 52;

let frames: FrameRequestCallback[];
let preference: EventTarget;
let resized: () => void;
let clock: number;
beforeEach(() => {
  frames = [];
  preference = new EventTarget();
  clock = 1000;
  vi.stubGlobal("window", { matchMedia: () => preference });
  vi.stubGlobal("getComputedStyle", () => ({ getPropertyValue: (name: string) => TIMES[name] ?? "" }));
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(callback: () => void) {
        resized = callback;
      }
      observe() {}
      disconnect() {}
    },
  );
  vi.stubGlobal("requestAnimationFrame", (frame: FrameRequestCallback) => frames.push(frame));
  vi.stubGlobal("cancelAnimationFrame", () => (frames.length = 0));
});
afterEach(() => vi.unstubAllGlobals());

const box = (left: number, top: number, width: number, height: number) => ({
  left,
  top,
  width,
  height,
  right: left + width,
  bottom: top + height,
});

/** A sidebar of five pages, or a phone's bar of them, whose links can be drawn smaller than their rows by a press. */
function navigation(way: "down" | "along", pressed = 1) {
  const links = [0, 1, 2, 3, 4].map((index) => {
    const row = way === "down" ? box(0, index * PITCH, 120, HEIGHT) : box(index * PITCH, 0, HEIGHT, 60);
    const middle = [(row.left + row.right) / 2, (row.top + row.bottom) / 2] as const;
    const [width, height] = [row.width * pressed, row.height * pressed];
    return {
      offsetWidth: row.width,
      offsetHeight: row.height,
      parentElement: { getBoundingClientRect: () => row },
      getBoundingClientRect: () => box(middle[0] - width / 2, middle[1] - height / 2, width, height),
    } as unknown as HTMLElement;
  });
  const size = way === "down" ? box(0, 0, 120, 4 * PITCH + HEIGHT) : box(0, 0, 4 * PITCH + HEIGHT, 60);
  const list = {
    clientWidth: size.width,
    clientHeight: size.height,
    getBoundingClientRect: () => size,
    querySelectorAll: () => links,
  };
  const element = { style: { inset: "" } };
  const marker = createNavMarker(element as unknown as HTMLElement, list as unknown as HTMLElement);
  /** Both edges along the way it travels. */
  const edges = (): readonly [number, number] => {
    const [top, right, bottom, left] = element.style.inset.split(" ").map(Number.parseFloat) as [
      number,
      number,
      number,
      number,
    ];
    return way === "down" ? [top, size.height - bottom] : [left, size.width - right];
  };
  return { edges, go: (index: number, still = false) => marker.to(links[index] as HTMLElement, still), list };
}

function draw(afterMs: number): void {
  clock += afterMs;
  frames.shift()?.(clock);
}
const length = ([start, end]: readonly [number, number]): number => end - start;

it.each(["down", "along"] as const)(
  "reaches the new page with its front edge and lets go of the old one (%s)",
  (way) => {
    const nav = navigation(way);
    nav.go(0)();
    expect(nav.edges()).toEqual([0, HEIGHT]);
    expect(frames).toHaveLength(0);
    nav.go(4);
    draw(0);
    let widest = 0;
    let last = nav.edges();
    for (let time = 0; frames.length > 0; time += 16) {
      draw(16);
      const now = nav.edges();
      // It only ever goes forward, and never beyond the first and the last page.
      expect(now[0]).toBeGreaterThanOrEqual(last[0] - 0.01);
      expect(now[1]).toBeGreaterThanOrEqual(last[1] - 0.01);
      expect(now[1]).toBeLessThanOrEqual(4 * PITCH + HEIGHT);
      // The back edge holds the page you leave at first.
      if (time < 48) expect(now[0]).toBeLessThan(1);
      widest = Math.max(widest, length(now));
      last = now;
    }
    expect(widest).toBeGreaterThan(3 * PITCH);
    expect(nav.edges()).toEqual([4 * PITCH, 4 * PITCH + HEIGHT]);
  },
);

it.each([
  ["back to the page it left", 0],
  ["on to a third page", 2],
])("turns from where it is drawn, without a jump and without standing still: %s", (_name, goal) => {
  const nav = navigation("down");
  nav.go(0)();
  const stop = nav.go(4);
  for (let frame = 0; frame < 4; frame++) draw(16);
  const before = nav.edges();
  draw(16);
  const drawn = nav.edges();
  const speed = drawn[1] - before[1];
  expect(speed).toBeGreaterThan(10);
  stop();
  nav.go(goal);
  expect(nav.edges()).toEqual(drawn);
  draw(16);
  const after = nav.edges();
  // Its front edge still has most of its speed one frame later.
  expect(after[1]).toBeGreaterThan(drawn[1]);
  expect(Math.abs(after[1] - drawn[1])).toBeLessThan(2 * speed);
  while (frames.length > 0) draw(16);
  expect(nav.edges()).toEqual([goal * PITCH, goal * PITCH + HEIGHT]);
});

it("spends a long stall between drawn frames as three frames, so the way is still drawn afterwards", () => {
  const nav = navigation("down");
  nav.go(0)();
  nav.go(4);
  draw(0);
  // The browser held rendering for a third of a second, as a view transition does while it captures the page.
  draw(325);
  const [back, front] = nav.edges();
  expect(front).toBeGreaterThan(HEIGHT);
  expect(front).toBeLessThan(4 * PITCH);
  expect(back).toBeLessThan(1);
  expect(frames).toHaveLength(1);
});

it("is there at once when it should stand still, when motion is reduced on the way, and when the list changes size", () => {
  const nav = navigation("down");
  nav.go(1);
  expect(nav.edges()).toEqual([PITCH, PITCH + HEIGHT]);
  nav.go(3, true)();
  expect(frames).toHaveLength(0);
  expect(nav.edges()).toEqual([3 * PITCH, 3 * PITCH + HEIGHT]);
  const stop = nav.go(0);
  for (let frame = 0; frame < 5; frame++) draw(16);
  preference.dispatchEvent(new Event("change"));
  expect(nav.edges()).toEqual([0, HEIGHT]);
  expect(frames).toHaveLength(0);
  stop();
  nav.go(4);
  for (let frame = 0; frame < 5; frame++) draw(16);
  nav.list.clientHeight += 10;
  resized();
  expect(nav.edges()).toEqual([4 * PITCH, 4 * PITCH + HEIGHT]);
  expect(frames).toHaveLength(0);
});

it("goes to the item at its full size, however small a press has drawn it", () => {
  const nav = navigation("down", 0.96);
  nav.go(2);
  expect(nav.edges()).toEqual([2 * PITCH, 2 * PITCH + HEIGHT]);
});
