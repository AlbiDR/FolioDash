import { describe, expect, it } from "vitest";
import { type PricedHolding, marketValues } from "../../../../../../core/prices/market-days";
import { statementLabels } from "../../../../../../core/statements/statement-labels";
import { type IsoDate, addDays, utcMidnight } from "../../../../../../core/values/iso-date";
import type { EuroCents } from "../../../../../../core/values/money";
import { estimatedGaps } from "../../../../presentation/charts/estimate/estimated-gap";
import type { Granularity } from "./chart-points";
import { rangeWindow } from "./chart-range";
import { chartLine } from "./step-points";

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

function drawn(
  funds: readonly PricedHolding[],
  step: Granularity,
  from: IsoDate | null = null,
  paid: readonly number[] = DATES.map(() => 9000),
) {
  const model = { dates: DATES, labels: statementLabels(DATES) };
  const totals = DATES.map((_, index) => funds.reduce((sum, fund) => sum + (fund.values[index] ?? 0), 0));
  const paths = estimatedGaps(
    DATES.map((date, index) => ({
      time: utcMidnight(date),
      valueCents: totals[index] ?? 0,
      netInvestedCents: paid[index] ?? 0,
      cashUnmoved: paid[index] === paid[index - 1] || index === 0,
    })),
    true,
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
  const chart = chartLine(
    model,
    { paths, series, observations: series },
    { line, invested: paid.at(-1) as EuroCents },
    { from, step },
  );
  const statements = (chart.series[0]?.points ?? []).map(({ time }) => text(time));
  const market = chart.paths.flatMap(({ days }) => (days ?? []).map(({ time }) => text(time)));
  return { ...chart, statements, market };
}

describe("the points of a line with published prices", () => {
  it("are all of them on Daily, beside every statement", () => {
    const { statements, market, paths } = drawn([holding()], "day");
    expect(statements).toEqual(DATES);
    expect(market).toHaveLength(98 - DATES.filter((date) => ![0, 6].includes(new Date(date).getUTCDay())).length);
    expect(paths.at(-1)).toMatchObject({ tail: true, heldNetInvestedCents: 9000 });
  });

  it("are the chart's own where there is no price at all", () => {
    const { paths, series, observations } = drawn([holding({ prices: [] })], "day");
    expect(paths.every(({ days }) => days === undefined)).toBe(true);
    expect(series).toBe(observations);
  });
});

describe("a range that begins after the last statement", () => {
  it("draws its days from the first price inside it to the newest", () => {
    const { from, start } = rangeWindow(DATES, "1W", LAST_PRICE as IsoDate);
    expect(from).toBe("2026-06-10");
    // Regression: read from the last statement alone, the chart had no stretch to go on from and was empty.
    expect(DATES[start]).toBe("2026-05-08");
    const cut = drawn([holding()], "day", from);
    expect(cut.lead?.date).toBe("2026-06-10");
    expect(cut.paths).toHaveLength(1);
    expect(cut.paths[0]?.days?.map(({ time }) => text(time)).at(-1)).toBe(LAST_PRICE);
  });
});
