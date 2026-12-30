import { describe, expect, it } from "vitest";
import type { IsoDate } from "../../../../../../core/values/iso-date";
import { DAY_MILLISECONDS, utcMidnight } from "../../../../../../core/values/iso-date";
import { demoPrices } from "../../../../app/demo/demo-prices";
import { type DemoVariant, demoLedger, demoUnits } from "../../../../app/demo/demo-portfolio";
import { overviewFromLedger } from "../../../../app/session/overview-from-ledger";
import { type DailyCurve, dayAt } from "../../../../presentation/charts/curve/daily-curve";
import { computeDashboard, computeFundSeries, portfolioLine } from "../dashboard-data";
import type { OverviewModel } from "../overview-model";
import { CHART_RANGE_IDS, pricedTo, rangeWindow } from "./chart-range";
import { fundPageLines, wholeFundLines } from "./fund-lines";
import { chartLine, drawnCurves, wholeLines } from "./step-points";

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
  curve: DailyCurve,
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

/** How often a line turns from rising to falling or back: fewer where it passes fewer points. */
function bends({ value }: DailyCurve): number {
  const ways = [...value].flatMap((now, day) => (day === 0 ? [] : [Math.sign(now - (value[day - 1] as number))]));
  const moving = ways.filter((way) => way !== 0 && !Number.isNaN(way));
  return moving.filter((way, index) => index > 0 && way !== moving[index - 1]).length;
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
    const whole = wholeFundLines(shown);
    expect(whole.size).toBe(shown.funds.length);
    let read = 0;
    for (const range of CHART_RANGE_IDS)
      for (const step of STEPS) {
        const series = computeFundSeries(shown, range, step, whole);
        const curves = drawnCurves(whole, series, step);
        for (const entry of series) {
          const curve = curves.get(entry.companionOf ?? entry.id);
          if (curve === undefined) throw new Error(`${entry.label} has no curve.`);
          const line = entry.companionOf === undefined ? "value" : "invested";
          expect(apart(curve, line, entry.points), `${entry.label}, ${range}, ${step}`).toEqual([]);
          read += entry.points.length;
        }
        // Another step is another line, for every fund (UI-55).
        if (step !== "day" && range === "All" && priced)
          for (const [id, { daily }] of whole)
            if (bends(daily) > 20) expect(bends(curves.get(id) as DailyCurve), id).toBeLessThan(bends(daily));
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
    const whole = wholeLines(shown, [{ id: "value", line: portfolioLine(shown, 0), prices }]);
    const daily = whole.get("value")?.daily;
    if (daily === undefined) throw new Error("The portfolio has no curve.");
    for (const range of CHART_RANGE_IDS)
      for (const step of STEPS) {
        const d = computeDashboard(shown, range);
        const line = { paths: d.estimatedIntervals, series: d.totalSeries, observations: d.estimateObservations };
        const { series } = chartLine(shown, line, prices, { from: d.window.from, step, curve: daily });
        const curve = drawnCurves(whole, series, step).get("value") as DailyCurve;
        // Another step has a shape of its own over the whole history, and is no other line by Day.
        if (step === "day") expect(curve).toBe(daily);
        else if (range === "All" && priced) expect(bends(curve)).toBeLessThan(bends(daily) / 2);
        // The line is quieter where less is known, by Week and Month with one tone from point to point (UI-60).
        if (priced) expect(curve.tones?.stepped, `${range}, ${step}`).toBe(step !== "day");
        if (priced && range === "All")
          expect(curve.tones?.pieces.some(({ start, gap }) => gap || start < 1)).toBe(true);
        for (const id of ["value", "invested"] as const)
          expect(
            apart(curve, id, series.find((entry) => entry.id === id)?.points ?? []),
            `${id}, ${range}, ${step}`,
          ).toEqual([]);
      }
  });
});
