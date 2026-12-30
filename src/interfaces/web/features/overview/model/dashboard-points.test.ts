import { describe, expect, it } from "vitest";
import { EMPTY_LEDGER, type LedgerState } from "../../../../../core/portfolio/ledger";
import { applyImport } from "../../../../../core/statements/import-plan";
import {
  type IsoDate,
  fromSpreadsheetSerial,
  parseIsoDate,
  toSpreadsheetSerial,
  utcMidnight,
} from "../../../../../core/values/iso-date";
import { parseIsin } from "../../../../../core/values/isin";
import { ZERO_CENTS, toEuroCents } from "../../../../../core/values/money";
import { overviewFromLedger } from "../../../app/session/overview-from-ledger";
import { chartLine } from "./chart/step-points";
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
  const points = (step: "day" | "week" | "month" = "day", range: "All" | "3M" = "All") => {
    const { totalSeries: series, estimatedIntervals: paths, window } = computeDashboard(model, range);
    const chart = { paths, series, observations: series };
    return (
      chartLine(model, chart, { line: undefined, invested: null }, { from: window.from, step }).series[0]?.points ?? []
    );
  };

  it("draws every statement without a step, exactly as for one statement a month", () => {
    expect(points()).toHaveLength(70);
    expect(points("day")).toHaveLength(70);
  });

  it("draws the last day of each week or month, with the first statement and the latest", () => {
    // 1 January 2026 is a Thursday: ten Sundays, the first statement and Wednesday 11 March.
    expect(points("week")).toHaveLength(12);
    // 31 January is day 30, 28 February is day 58 and 11 March is day 69.
    expect(points("month").map((point) => point.value)).toEqual([1000, 1030, 1058, 1069]);
    expect(points("week").at(-1)?.time).toBe(utcMidnight(model.dates.at(-1) as IsoDate));
  });

  it("keeps the fund lines on the points of Performance", () => {
    for (const step of ["week", "month"] as const) {
      const times = points(step).map(({ time }) => time);
      for (const line of computeDashboard(model, "All", [], step).fundSeries)
        expect(line.points.map(({ time }) => time)).toEqual(times);
    }
  });

  it("changes only the points, never the month rows or their figures", () => {
    const week = computeDashboard(model, "All", [], "week");
    const month = computeDashboard(model, "All", [], "month");
    expect(week.bars).toEqual(month.bars);
    expect(week.metricTrends).toEqual(month.metricTrends);
    expect(week.metricTimes).toEqual(month.metricTimes);
  });

  it("applies the range before the step", () => {
    expect(points("month", "3M").at(-1)?.value).toBe(1069);
  });
});
