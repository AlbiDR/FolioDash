import { describe, expect, it } from "vitest";
import type { LeavingRow } from "../leaving-rows";
import { nearRows } from "./near-rows";

const rows = (count: number, leaving = false): LeavingRow<string>[] =>
  Array.from({ length: count }, (_, index) => ({ item: `day ${String(index)}`, leaving }));
const self = (item: string): string => item;

describe("near rows", () => {
  it("draws a short list whole", () => {
    const short = rows(48);
    expect(nearRows(short, self, new Set())).toBe(short);
  });
  it("leaves the far rows of a long list for later when none is drawn yet", () => {
    expect(nearRows(rows(500), self, new Set())).toEqual(rows(48));
  });
  it("keeps a far row that is drawn already, in its place", () => {
    const shown = nearRows(rows(500), self, new Set(["day 80", "day 300"]));
    expect(shown.slice(48).map((row) => row.item)).toEqual(["day 80", "day 300"]);
  });
  it("lets a far row that leaves go at once", () => {
    expect(nearRows(rows(500, true), self, new Set(rows(500).map((row) => row.item)))).toHaveLength(48);
  });
});
