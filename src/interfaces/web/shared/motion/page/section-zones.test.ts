import { expect, it } from "vitest";
import { readingLine, sectionAt, sectionZones } from "./section-zones";

const place = (id: string, top: number, bottom: number) => ({ id, top, bottom });
/** The section at every 50 pixels down a page of 1000, each named once in a row. */
function way(places: Parameters<typeof sectionZones>[0]): string[] {
  const zones = sectionZones(places);
  const seen = Array.from({ length: 21 }, (_, step) => sectionAt(zones, step * 50) ?? "");
  return seen.filter((id, index) => id !== seen[index - 1]);
}

it("gives each section the page from its top to the next one's, and the first what is above it", () => {
  const zones = sectionZones([place("one", 100, 300), place("two", 320, 700)]);
  expect([0, 100, 310, 320, 900].map((line) => sectionAt(zones, line))).toEqual(["one", "one", "one", "two", "two"]);
});

it("gives sections that share a row a turn each, in the order of the bar", () => {
  const zones = sectionZones([place("verify", 200, 500), place("organize", 200, 600), place("storage", 620, 900)]);
  expect(zones).toEqual([
    { id: "verify", from: 200 },
    { id: "organize", from: 400 },
    { id: "storage", from: 620 },
  ]);
  // A pixel of difference between the two does not change whose turn is first.
  expect(way([place("verify", 201, 500), place("organize", 200, 600), place("storage", 620, 900)])).toEqual([
    "verify",
    "organize",
    "storage",
  ]);
});

it("names nothing on a page without sections", () => {
  expect(sectionAt(sectionZones([]), 100)).toBeUndefined();
});

it("reads the middle of the window, and its foot at the end of the page, never going back on the way", () => {
  expect(readingLine(0, 800, 3000)).toBe(400);
  expect(readingLine(1000, 800, 3000)).toBe(1400);
  expect(readingLine(2200, 800, 3000)).toBe(3000);
  // A short page starts at the middle too, and a page that does not scroll stays there.
  expect(readingLine(0, 800, 900)).toBe(400);
  expect(readingLine(100, 800, 900)).toBe(900);
  expect(readingLine(0, 800, 800)).toBe(400);
  const lines = Array.from({ length: 221 }, (_, step) => readingLine(step * 10, 800, 3000));
  expect(lines.every((line, index) => index === 0 || line > (lines[index - 1] ?? 0))).toBe(true);
});

it("holds the section on a border until the page is clearly in the next one, both ways", () => {
  const zones = sectionZones([place("one", 100, 300), place("two", 320, 700)]);
  expect([319, 320, 330, 336].map((line) => sectionAt(zones, line, "one"))).toEqual(["one", "one", "one", "two"]);
  expect([320, 319, 305, 303].map((line) => sectionAt(zones, line, "two"))).toEqual(["two", "two", "two", "one"]);
});
