import { describe, expect, it } from "vitest";
import type { IsoDate } from "../../../../../../core/values/iso-date";
import type { OverviewFund } from "../overview-model";
import { countChangeNote } from "./count-changes";
import { priceLine } from "./fund-lines";
import { stepPoints } from "./step-points";

const dates = ["2026-01-31", "2026-02-14", "2026-02-28", "2026-03-31"] as IsoDate[];
const changes = [null, { from: "100", to: "1200.5" }, null, null];

describe("a share count that changed with no money", () => {
  /** The points at which the value per share starts again, by date. */
  const restarts = (step: "day" | "month", start = 0): string[] => {
    const fund = { isin: "X", actions: ["Start", "Keep", "Keep", "Keep"], values: [1, 1, 1, 1], countChanges: changes };
    const shown = { ...fund, prices: [10, 11, 12, 13] } as unknown as OverviewFund;
    const line = priceLine({ dates, months: [] }, shown, start);
    const { series } = step === "day" ? line : stepPoints(line, step);
    return (series[0]?.points ?? []).flatMap(({ time, breakBefore }) =>
      breakBefore === true ? [new Date(time).toISOString().slice(0, 10)] : [],
    );
  };

  it("breaks the line at its own statement", () => {
    expect(restarts("day")).toEqual(["2026-01-31", "2026-02-14"]);
  });
  it("breaks a monthly line there too, and nowhere else", () => {
    expect(restarts("month")).toEqual(["2026-01-31", "2026-02-14"]);
  });
  it("breaks nothing before the range that is shown", () => {
    expect(restarts("day", 2)).toEqual([]);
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
