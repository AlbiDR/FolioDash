import { describe, expect, it } from "vitest";
import { type PricedHolding, marketValues } from "../../../../../../core/prices/market-days";
import { statementLabels } from "../../../../../../core/statements/statement-labels";
import { type IsoDate, addDays, utcMidnight } from "../../../../../../core/values/iso-date";
import type { EuroCents } from "../../../../../../core/values/money";
import { type EstimatedGapPath, estimatedGaps } from "../../../../presentation/charts/estimate/estimated-gap";
import type { Granularity } from "./chart-points";
import { marketChart } from "./market-points";

const text = (time: number): string => new Date(time).toISOString().slice(0, 10);
/** Closings the way a person makes them: some on the first days of the next month, one late. */
const DATES = ["2026-01-31", "2026-03-02", "2026-04-02", "2026-05-08", "2026-06-02"] as IsoDate[];
const LAST_PRICE = "2026-06-17";

/** Ten shares at a price that grows one cent a day, with a price on every weekday. */
const priceOn = (date: IsoDate): number =>
  10 + (utcMidnight(date) - utcMidnight(DATES[0] as IsoDate)) / 86_400_000 / 100;
function holding(change: Partial<PricedHolding> = {}, without: readonly string[] = []): PricedHolding {
  const prices: [IsoDate, number][] = [];
  for (let date = "2026-02-02" as IsoDate; date <= LAST_PRICE; date = addDays(date, 1) as IsoDate)
    if (![0, 6].includes(new Date(date).getUTCDay()) && !without.includes(date)) prices.push([date, priceOn(date)]);
  return {
    values: DATES.map((date) => Math.round(priceOn(date) * 1000) as EuroCents),
    netInvested: DATES.map(() => 9000 as EuroCents),
    units: DATES.map(() => "10"),
    prices,
    ...change,
  };
}

function drawn(funds: readonly PricedHolding[], step: Granularity) {
  const model = { dates: DATES, labels: statementLabels(DATES) };
  const totals = DATES.map((_, index) => funds.reduce((sum, fund) => sum + (fund.values[index] ?? 0), 0));
  const paths = estimatedGaps(
    DATES.map((date, index) => ({
      time: utcMidnight(date),
      valueCents: totals[index] ?? 0,
      netInvestedCents: 9000,
      cashUnmoved: true,
    })),
  );
  const series = [
    {
      id: "value",
      label: "Value",
      points: DATES.map((date, index) => ({ time: utcMidnight(date), value: totals[index] ?? 0 })),
    },
    {
      id: "checkpoints",
      label: "Checkpoint",
      markers: true,
      points: [{ time: utcMidnight("2026-04-02" as IsoDate), value: 1 }],
    },
  ];
  const line = marketValues(funds, DATES) ?? undefined;
  const chart = marketChart(model, { paths, series, observations: series }, line, step, 9000 as EuroCents);
  const statements = (chart.series[0]?.points ?? []).map(({ time }) => text(time));
  const market = chart.paths.flatMap(({ days }) => (days ?? []).map(({ time }) => text(time)));
  return { ...chart, statements, market };
}
const continuous = (paths: readonly EstimatedGapPath[]): boolean =>
  paths.every((path, index) => index === 0 || paths[index - 1]?.end === path.start);

describe("the points of a line with published prices", () => {
  it("are all of them on Daily, beside every statement", () => {
    const { statements, market, paths } = drawn([holding()], "day");
    expect(statements).toEqual(DATES);
    expect(market).toHaveLength(98 - DATES.filter((date) => ![0, 6].includes(new Date(date).getUTCDay())).length);
    expect(paths.at(-1)).toMatchObject({ tail: true, heldNetInvestedCents: 9000 });
  });

  it("are the last trading day of each month, and the latest statement and newest price beside them", () => {
    const { statements, market, paths, series } = drawn([holding()], "month");
    expect(market).toEqual(["2026-02-27", "2026-03-31", "2026-04-30", "2026-06-17"]);
    expect(statements).toEqual(["2026-01-31", "2026-06-02"]);
    expect(continuous(paths)).toBe(true);
    // A checkpoint is an observation of its own, also on the day of a statement that gave way.
    expect(series[1]?.points).toHaveLength(1);
  });

  it("are the last trading day of each week, and the statement of a week where it is the last thing known", () => {
    const { market, statements, paths } = drawn([holding()], "week");
    expect(market.slice(0, 5)).toEqual(["2026-02-06", "2026-02-13", "2026-02-20", "2026-02-27", "2026-03-06"]);
    expect(statements).toEqual(["2026-01-31", "2026-05-08", "2026-06-02"]);
    expect(continuous(paths)).toBe(true);
  });

  it("stay the statement where a fund has no price that day", () => {
    const { statements, market } = drawn([holding(), holding({}, ["2026-03-31"])], "month");
    expect(statements).toEqual(["2026-01-31", "2026-04-02", "2026-06-02"]);
    expect(market).toEqual(["2026-02-27", "2026-04-30", "2026-06-17"]);
  });

  it("stay the statement where the shares changed around it, because the day of the change is not known", () => {
    const { statements } = drawn([holding({ units: ["10", "10", "11", "11", "11"] })], "month");
    expect(statements).toEqual(
      ["2026-01-31", "2026-03-02", "2026-04-02", "2026-06-02"].filter((date) => date !== "2026-03-02"),
    );
  });

  it("are one for each month also where it holds several statements, with their money at the last one", () => {
    const funds = [
      holding({
        prices: [["2026-06-17" as IsoDate, 11]],
        values: [100_00, 110_00, 130_00, 131_00, 132_00].map((cents) => cents as EuroCents),
      }),
    ];
    const dates = ["2026-02-10", "2026-03-10", "2026-03-16", "2026-03-20", "2026-06-10"] as IsoDate[];
    const paid = [90_00, 90_00, 105_00, 105_00, 105_00];
    const paths = estimatedGaps(
      dates.map((date, index) => ({
        time: utcMidnight(date),
        valueCents: funds[0]?.values[index] ?? 0,
        netInvestedCents: paid[index] ?? 0,
      })),
    );
    const line = marketValues(funds, dates) ?? undefined;
    const model = { dates, labels: statementLabels(dates) };
    const chart = marketChart(model, { paths, series: [], observations: [] }, line, "month", null);
    expect(chart.paths.map(({ start, end }) => [text(start), text(end)])).toEqual([
      ["2026-02-10", "2026-03-20"],
      ["2026-03-20", "2026-06-10"],
      ["2026-06-10", "2026-06-17"],
    ]);
    // 131,00 less the 15,00 paid in on the way.
    expect(chart.paths[0]).toMatchObject({ beforeCashCents: 116_00, endCents: 131_00, heldNetInvestedCents: null });
  });

  it("are the chart's own where there is no price at all", () => {
    const { paths, series, observations } = drawn([holding({ prices: [] })], "month");
    expect(paths.every(({ days }) => days === undefined)).toBe(true);
    expect(series).toBe(observations);
  });
});
