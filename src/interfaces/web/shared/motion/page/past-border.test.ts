import { expect, it, vi } from "vitest";
import { pastBorder, staysNearest } from "./past-border";

/** Left of 100 and right of it. */
const side = (at: number) => (away: number) => (at + away < 100 ? "left" : "right");
const along = (way: readonly number[], margin: number): string[] => {
  let held: string | null = null;
  return way.map((at) => (held = pastBorder(held, margin, side(at))));
};

it("changes nothing for a tremble on the border, from either side", () => {
  expect(new Set(along([98, 100, 99, 101, 99, 100, 101], 2))).toEqual(new Set(["left"]));
  expect(new Set(along([102, 99, 100, 98, 101, 99], 2))).toEqual(new Set(["right"]));
});

it("changes once the place is clearly past the border, on the way there and back", () => {
  expect(along([90, 101, 102, 110, 99, 98, 97], 2)).toEqual([
    "left",
    "left",
    "right",
    "right",
    "right",
    "right",
    "left",
  ]);
});

it("follows a jump at once, and decides by the place itself while nothing is held", () => {
  expect(along([10, 500, 20], 2)).toEqual(["left", "right", "left"]);
  const chosenAt = vi.fn(side(100));
  expect(pastBorder(undefined, 2, chosenAt)).toBe("right");
  expect(chosenAt).toHaveBeenCalledTimes(1);
});

it("chooses what the place is exactly on, however close the others lie, and passes over none", () => {
  for (const apart of [0.5, 1, 2, 3, 20]) {
    const places = [0, apart, 2 * apart];
    const sweep = (way: readonly number[]): number[] => {
      let held = way[0] === 0 ? 0 : 2;
      const seen = [held];
      for (const at of way) {
        const to = places.map((place) => Math.abs(place - at));
        const next = to.indexOf(Math.min(...to));
        const [toHeld = 0, toNext = 0] = [to[held], to[next]];
        const between = Math.abs((places[held] ?? 0) - (places[next] ?? 0));
        if (next !== held && !staysNearest(toHeld, toNext, between, 2)) seen.push((held = next));
        if (toNext === 0) expect(held).toBe(next);
      }
      return seen;
    };
    const way = Array.from({ length: 41 }, (_, step) => (step / 20) * apart);
    expect(sweep(way)).toEqual([0, 1, 2]);
    expect(sweep([...way].reverse())).toEqual([2, 1, 0]);
  }
});

it("keeps the held one halfway, and lets go beyond the last one", () => {
  expect(staysNearest(11, 9, 20, 2)).toBe(true);
  expect(staysNearest(13, 7, 20, 2)).toBe(false);
  expect(staysNearest(10, 7, 3, 2)).toBe(false);
});
