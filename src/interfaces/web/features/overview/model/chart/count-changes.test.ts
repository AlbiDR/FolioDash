import { describe, expect, it } from "vitest";
import type { IsoDate } from "../../../../../../core/values/iso-date";
import { countBreaks, countChangeNote } from "./count-changes";

const dates = ["2026-01-31", "2026-02-14", "2026-02-28", "2026-03-31"] as IsoDate[];
const changes = [null, { from: "100", to: "1200.5" }, null, null];

describe("a share count that changed with no money", () => {
  it("breaks the line at its own statement", () => {
    expect([...countBreaks(changes, 0, [0, 1, 2, 3])]).toEqual([1]);
  });
  it("breaks a monthly line at the month it happened in", () => {
    expect([...countBreaks(changes, 0, [0, 2, 3])]).toEqual([2]);
  });
  it("breaks nothing before the range that is shown", () => {
    expect(countBreaks(changes, 2, [2, 3]).size).toBe(0);
    expect(countChangeNote(dates, changes, 2, false)).toBeUndefined();
  });
  it("says when and by how much, and leaves the counts out while amounts are hidden", () => {
    expect(countChangeNote(dates, changes, 0, false)).toContain("14 February 2026 (100 → 1˙200,5)");
    const hidden = countChangeNote(dates, changes, 0, true);
    expect(hidden).toContain("14 February 2026");
    expect(hidden).not.toContain("100");
  });
  it("names two changes, and only counts them from three on, so the note stays one sentence", () => {
    const change = { from: "100", to: "101" };
    expect(countChangeNote(dates, [null, change, change, null], 0, false)).toContain("28 February 2026 (100 → 101)");
    expect(countChangeNote(dates, [null, change, change, change], 0, false)).toBe(
      "Your shares changed 3 times with no money moved, so the line starts again each time.",
    );
  });
});
