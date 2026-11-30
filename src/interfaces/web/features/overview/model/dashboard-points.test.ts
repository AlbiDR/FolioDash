import { describe, expect, it } from "vitest";
import { EMPTY_LEDGER, type LedgerState } from "../../../../../core/portfolio/ledger";
import { applyImport } from "../../../../../core/statements/import-plan";
import { fromSpreadsheetSerial, parseIsoDate, toSpreadsheetSerial } from "../../../../../core/values/iso-date";
import { parseIsin } from "../../../../../core/values/isin";
import { ZERO_CENTS, toEuroCents } from "../../../../../core/values/money";
import { overviewFromLedger } from "../../../app/session/overview-from-ledger";
import { utcTime } from "./chart/chart-data";
import { computeDashboard } from "./dashboard-data";

// Synthetic figures only: fund A is worth 1,000 euros plus one euro for each day since 1 January 2026.

function isin(): string {
  for (let digit = 0; digit < 10; digit++) {
    const candidate = parseIsin(`XSDOTSA0000${String(digit)}`);
    if (candidate !== null) return candidate;
  }
  throw new Error("no check digit");
}
const A = isin();

function ledger(days: readonly number[]): LedgerState {
  const first = parseIsoDate("2026-01-01");
  if (first === null) throw new Error("bad date");
  let state = EMPTY_LEDGER;
  days.forEach((offset, index) => {
    const on = fromSpreadsheetSerial(toSpreadsheetSerial(first) + offset, false);
    const date = on === null ? null : parseIsoDate(on);
    const cents = toEuroCents((1000 + offset) * 100);
    if (date === null || cents === null) throw new Error("bad input");
    const result = applyImport(
      state,
      { funds: [{ isin: A, name: "Dots", marketValue: cents }], fundsSubtotal: cents },
      date,
      [
        {
          isin: A,
          action: index === 0 ? "Start" : "Keep",
          moneyIn: ZERO_CENTS,
          moneyOut: ZERO_CENTS,
          comment: "",
          ...(index === 0 ? { openingNetInvested: toEuroCents(90_000) ?? ZERO_CENTS } : {}),
        },
      ],
      `d-${String(offset)}`,
      "valuation-date",
    );
    if (!result.ok) throw new Error(JSON.stringify(result.issues));
    state = result.state;
  });
  return state;
}

const daily = Array.from({ length: 70 }, (_, index) => index);

describe("chart points on a dense history", () => {
  const model = overviewFromLedger(ledger(daily), "recorded");
  const points = (step?: "day" | "week" | "month") =>
    computeDashboard(model, "All", [], step).totalSeries[0]?.points ?? [];

  it("draws every statement without a step, exactly as for one statement a month", () => {
    expect(points()).toHaveLength(70);
    expect(points("day")).toHaveLength(70);
  });

  it("draws the last statement of each week or month", () => {
    // 1 January 2026 is a Thursday: 10 weeks of Monday to Sunday plus the 1 to 4 January and 9 to 11 March ends.
    expect(points("week").length).toBe(11);
    // 70 days from 1 January end on 11 March: January, February and part of March.
    expect(points("month")).toHaveLength(3);
  });

  it("makes every point an exact statement value, closing each bucket and ending on the latest", () => {
    const values = points("month").map((point) => point.value);
    // 31 January is day 30, 28 February is day 58 and 11 March is day 69.
    expect(values).toEqual([1030, 1058, 1069]);
    const latest = model.dates.at(-1);
    if (latest === undefined) throw new Error("no statements");
    expect(points("week").at(-1)?.time).toBe(utcTime(latest));
    expect(points("week").at(-1)?.value).toBe(1069);
  });

  it("keeps the trend, hero and fund lines on the same points", () => {
    const dashboard = computeDashboard(model, "All", [], "week");
    expect(dashboard.heroTrend).toHaveLength(dashboard.shownTimes.length);
    expect(dashboard.fundSeries.every((line) => line.points.length === dashboard.shownTimes.length)).toBe(true);
    expect(dashboard.totalSeries[1]?.points).toHaveLength(dashboard.shownTimes.length);
  });

  it("changes only the points, never the month rows or their figures", () => {
    const week = computeDashboard(model, "All", [], "week");
    const month = computeDashboard(model, "All", [], "month");
    expect(week.bars).toEqual(month.bars);
    expect(week.metricTrends).toEqual(month.metricTrends);
    expect(week.metricTimes).toEqual(month.metricTimes);
  });

  it("applies the range before the step", () => {
    const recent = computeDashboard(model, "3M", [], "month").totalSeries[0]?.points ?? [];
    expect(recent.length).toBeLessThanOrEqual(3);
    expect(recent.at(-1)?.value).toBe(1069);
  });
  it("describes each weekly or monthly point by its statements, and nothing at the daily step", () => {
    const month = computeDashboard(model, "All", [], "month");
    const entries = [...month.buckets.values()];
    // 31 January days, 28 February days and 11 March days from 1 January.
    expect(entries.map((bucket) => bucket.count)).toEqual([31, 28, 11]);
    expect(entries.map((bucket) => bucket.label)).toEqual(["January 2026", "February 2026", "March 2026"]);
    // The closing value is the plotted point, and the range spans the month's first to last statement.
    expect(entries.map((bucket) => bucket.close)).toEqual([1030, 1058, 1069]);
    expect(entries.map((bucket) => bucket.low)).toEqual([1000, 1031, 1059]);
    expect(entries.map((bucket) => bucket.high)).toEqual([1030, 1058, 1069]);
    for (const [time, bucket] of month.buckets)
      expect(month.totalSeries[0]?.points.find((point) => point.time === time)?.value).toBe(bucket.close);
    expect(computeDashboard(model, "All", [], "day").buckets.size).toBe(0);
    expect(computeDashboard(model, "All").buckets.size).toBe(0);
  });
});
