import { expect, it } from "vitest";
import { edgesAt, placeAmong, trackOf } from "./passing-marker";

const WEEK = ["2026-12-21", "2026-12-22", "2026-12-23", "2026-12-24", "2026-12-25"];

it("finds a day in the week, or the side of the week it lies on", () => {
  expect(placeAmong(WEEK, "2026-12-23")).toBe(2);
  expect(placeAmong(WEEK, "2026-12-20")).toBe(-1);
  expect(placeAmong(WEEK, "2026-12-26")).toBe(5);
});

it("gives a day outside the list no size, on the end it lies past", () => {
  expect(edgesAt(2, 5)).toEqual([2, 3]);
  expect(edgesAt(-1, 5)).toEqual([0, 0]);
  expect(edgesAt(5, 5)).toEqual([5, 5]);
});

const box = (left: number, top: number, width = 80, height = 50) => ({
  left,
  top,
  width,
  height,
  bottom: top + height,
});

it("reads the distance of rows and of tiles", () => {
  expect(trackOf([box(0, 10), box(0, 66), box(0, 122)])).toEqual({ down: true, pitch: 56, gap: 6 });
  expect(trackOf([box(5, 0), box(90, 0), box(175, 0)])).toEqual({ down: false, pitch: 85, gap: 5 });
});

it("has no track where the marker would miss an item, or where nothing is drawn", () => {
  expect(trackOf([box(0, 0), box(0, 56), box(0, 130)])).toBeNull();
  expect(trackOf([box(0, 0)])).toBeNull();
  expect(trackOf([box(0, 0, 0, 0), box(0, 0, 0, 0)])).toBeNull();
});
