import { describe, expect, it } from "vitest";
import type { IsoDate } from "../../../../../../core/values/iso-date";
import { DAY_MILLISECONDS, utcMidnight } from "../../../../../../core/values/iso-date";
import { demoPrices } from "../../../../app/demo/demo-prices";
import { type DemoVariant, demoLedger, demoUnits } from "../../../../app/demo/demo-portfolio";
import { overviewFromLedger } from "../../../../app/session/overview-from-ledger";
import { dayAt } from "../../../../presentation/charts/curve/daily-curve";
import { computeDashboard, computeFundSeries, portfolioLine } from "../dashboard-data";
import type { OverviewModel } from "../overview-model";
import { CHART_RANGE_IDS, pricedTo, rangeWindow } from "./chart-range";
import { fundCurves, fundPageLines } from "./fund-lines";
import { chartCurves, chartLine } from "./step-points";

const STEPS = ["day", "week", "month"] as const;

function model(variant: DemoVariant, priced: boolean): OverviewModel {
  const ledger = demoLedger(variant);
  const newest = ledger.snapshots.at(-1)?.date;
  const isins = new Set(ledger.funds.map(({ isin }) => isin));
  if (!priced || newest === undefined) return overviewFromLedger(ledger, "recorded", demoUnits(variant));
  const today = utcMidnight(newest) + 20 * DAY_MILLISECONDS;
  const prices = [...isins].map((isin) => {
    const answer = demoPrices(`eod/${isin}.EUFUND?from=2000-01-01`, today);
    return [isin, Array.isArray(answer) ? (answer.slice(1) as [IsoDate, number][]) : []] as const;
  });
  return overviewFromLedger(ledger, "recorded", demoUnits(variant), Object.fromEntries(prices));
}

/** Every point a chart reads, on every range and step, beside what its curve has on that day. */
function apart(
  curve: NonNullable<ReturnType<ReturnType<typeof chartCurves>["get"]>>,
  line: "value" | "invested",
  points: readonly { readonly time: number; readonly value: number | null }[],
): string[] {
  return points.flatMap(({ time, value }) => {
    if (value === null) return [];
    const drawn = curve[line][dayAt(curve, time)] ?? NaN;
    return Math.abs(drawn - value) < 0.005
      ? []
      : [`${line} ${new Date(time).toISOString().slice(0, 10)}: point ${String(value)}, line ${String(drawn)}`];
  });
}

describe.each([
  ["typical", true],
  ["typical", false],
  ["many", false],
  ["different", false],
  ["frequent", false],
] as const)("the curves of the %s demo, with prices: %s", (variant, priced) => {
  const shown = model(variant, priced);

  it("have every point of Value of each fund on them", () => {
    if (priced) expect(shown.marketValue).toBeDefined();
    const curves = fundCurves(shown);
    expect(curves.size).toBe(shown.funds.length);
    let read = 0;
    for (const range of CHART_RANGE_IDS)
      for (const step of STEPS)
        for (const entry of computeFundSeries(shown, range, step, curves)) {
          const curve = curves.get(entry.companionOf ?? entry.id);
          if (curve === undefined) throw new Error(`${entry.label} has no curve.`);
          const line = entry.companionOf === undefined ? "value" : "invested";
          expect(apart(curve, line, entry.points), `${entry.label}, ${range}, ${step}`).toEqual([]);
          read += entry.points.length;
        }
    expect(read).toBeGreaterThan(100);
  });

  it("have every point of each fund's own page on them", () => {
    let read = 0;
    for (const fund of shown.funds)
      for (const range of CHART_RANGE_IDS)
        for (const step of STEPS) {
          const { from, start } = rangeWindow(shown.dates, range, pricedTo(shown));
          for (const [chart, line] of Object.entries(fundPageLines(shown, fund, from, start, step))) {
            const curve = line.curves.get("value");
            const points = (id: string) => line.series.find((entry) => entry.id === id)?.points ?? [];
            if (curve === undefined) continue;
            for (const id of ["value", "invested"] as const)
              expect(apart(curve, id, points(id)), `${fund.name}, ${chart}, ${id}, ${range}, ${step}`).toEqual([]);
            read += points("value").length;
          }
        }
    expect(read).toBeGreaterThan(100);
  });

  it("have every point of Performance on them", () => {
    const prices = { line: shown.marketValue, invested: shown.totals.at(-1)?.invested ?? null };
    const curve = chartCurves(shown, [{ id: "value", line: portfolioLine(shown, 0), prices }]).get("value");
    if (curve === undefined) throw new Error("The portfolio has no curve.");
    for (const range of CHART_RANGE_IDS)
      for (const step of STEPS) {
        const d = computeDashboard(shown, range);
        const line = { paths: d.estimatedIntervals, series: d.totalSeries, observations: d.estimateObservations };
        const { series } = chartLine(shown, line, prices, { from: d.window.from, step, curve });
        for (const id of ["value", "invested"] as const)
          expect(
            apart(curve, id, series.find((entry) => entry.id === id)?.points ?? []),
            `${id}, ${range}, ${step}`,
          ).toEqual([]);
      }
  });
});
