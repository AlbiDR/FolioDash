import { describe, expect, it } from "vitest";
import { EMPTY_LEDGER, type LedgerState } from "../../../../core/portfolio/ledger";
import { validateLedger } from "../../../../core/portfolio/ledger";
import type { MarketPrices } from "../../../../core/prices/market-days";
import { applyImport } from "../../../../core/statements/import-plan";
import { utcMidnight, type IsoDate } from "../../../../core/values/iso-date";
import { type EuroCents, ZERO_CENTS } from "../../../../core/values/money";
import { computeDashboard, computeFundSeries } from "../../features/overview/model/dashboard-data";
import { monthChange } from "../../features/overview/model/month-change/month-change";
import { shareSegments } from "../../features/overview/model/share-segments";
import { overviewFromLedger } from "./overview-from-ledger";

const A = "US0378331005";
const B = "AU0000XVGZA3";
const day = (text: string) => text as IsoDate;
const cents = (amount: number) => amount as EuroCents;

/** Two funds of ten shares each, at every statement worth the euros given. Nothing is paid in after the first one. */
function overview(statements: readonly (readonly [string, number, number])[], prices: MarketPrices) {
  let state: LedgerState = EMPTY_LEDGER;
  statements.forEach(([on, a, b], index) => {
    const line = (isin: string) => ({
      isin,
      action: index === 0 ? ("Start" as const) : ("Keep" as const),
      moneyIn: ZERO_CENTS,
      moneyOut: ZERO_CENTS,
      comment: "",
      ...(index === 0 ? { openingNetInvested: cents(90_00) } : {}),
    });
    const next = applyImport(
      state,
      {
        funds: [
          { isin: A, name: "Fund A", marketValue: cents(a * 100) },
          { isin: B, name: "Fund B", marketValue: cents(b * 100) },
        ],
        fundsSubtotal: cents((a + b) * 100),
      },
      day(on),
      [line(A), line(B)],
      on,
      "valuation-date",
    );
    if (!next.ok) throw new Error(JSON.stringify(next.issues));
    state = next.state;
  });
  expect(validateLedger(state, "valuation-date")).toEqual([]);
  const units = statements.map(([on]) => ({ date: day(on), units: { [A]: "10", [B]: "10" } }));
  return overviewFromLedger(state, "recorded", units, prices);
}

const CLOSED_NOVEMBER = [
  ["2026-10-31", 100, 100],
  ["2026-11-30", 104, 102],
] as const;

describe("the figures of now", () => {
  it("are the last statement's without a newer price, a price on its own day included", () => {
    const model = overview(CLOSED_NOVEMBER, { [A]: [[day("2026-11-30"), 99]] });
    expect(model.now).toMatchObject({ date: "2026-11-30", market: null, value: 206_00, gain: 26_00 });
    expect(model.funds[0]?.pricedOn).toBeUndefined();
  });

  it("stand on the newest price, in the month it falls in, and the closed month becomes last month", () => {
    const model = overview(CLOSED_NOVEMBER, {
      [A]: [[day("2026-12-03"), 10.7]],
      [B]: [[day("2026-12-03"), 10.1]],
    });
    expect(model.now).toMatchObject({
      date: "2026-12-03",
      market: { priced: 2, held: 2 },
      value: 208_00,
      invested: 180_00,
      gain: 28_00,
      headline: { inProgress: true, current: { gain: 2_00, since: "2026-11-30" }, previous: { gain: 6_00 } },
    });
    // The statements' own figures stay.
    expect(model.totals.at(-1)?.value).toBe(206_00);
    expect(model.statementMonths.at(-1)?.date).toBe("2026-11-30");
  });

  it("replace a running month's figures in the same month, without a second row for it", () => {
    const model = overview([CLOSED_NOVEMBER[0], CLOSED_NOVEMBER[1], ["2026-12-10", 105, 103]], {
      [A]: [[day("2026-12-29"), 10.9]],
      [B]: [[day("2026-12-29"), 10.4]],
    });
    expect(model.now?.months.map(({ period }) => period)).toEqual(["2026-10-01", "2026-11-01", "2026-12-01"]);
    // 213,00 less the 206,00 of November's close. A price closes the month on its last day alone.
    expect(model.now?.headline).toMatchObject({ inProgress: true, current: { gain: 7_00 }, previous: { gain: 6_00 } });
  });

  it("start the new year from December's close", () => {
    const model = overview([CLOSED_NOVEMBER[1], ["2026-12-31", 110, 100]], { [A]: [[day("2027-01-05"), 11.3]] });
    expect(model.now?.yearTotals.at(-1)).toMatchObject({ year: 2027, partial: false, to: "2027-01-05" });
    expect(model.now?.months.at(-1)?.yearToDateGain).toBe(3_00);
  });

  it("estimate the end of a month that has neither a statement nor a price on it", () => {
    // Fund A goes from 104,00 to 111,20 in thirty-six days, thirty-one of them in December.
    const model = overview(CLOSED_NOVEMBER, { [A]: [[day("2027-01-05"), 11.12]] });
    expect(model.now?.headline).toMatchObject({
      current: { gain: 1_00, since: "2026-12-31" },
      previous: { gain: 6_20, date: "2026-12-31" },
    });
    expect(model.now?.months.at(-2)?.market).toEqual({ priced: 0, held: 2 });
  });

  it("finish a month on the price of its last day, once every fund has one", () => {
    const last = day("2026-12-31");
    const all = overview(CLOSED_NOVEMBER, { [A]: [[last, 11]], [B]: [[last, 10.3]] });
    expect(all.now?.headline).toMatchObject({ inProgress: false, current: { gain: 7_00 }, previous: null });
    const some = overview(CLOSED_NOVEMBER, { [A]: [[last, 11]] });
    expect(some.now?.headline).toMatchObject({ inProgress: true, previous: { gain: 6_00 } });
  });

  it("keep a fund without a new price at its last known value and say how many have one", () => {
    const model = overview(CLOSED_NOVEMBER, {
      [A]: [
        [day("2026-12-03"), 10.7],
        [day("2026-12-04"), 10.8],
      ],
    });
    expect(model.now).toMatchObject({ value: 210_00, market: { priced: 1, held: 2 } });
    expect(model.funds.map(({ pricedOn }) => pricedOn)).toEqual(["2026-12-04", undefined]);
    expect(model.funds[1]?.latest?.value).toBe(102_00);
  });

  it("are the same on every card, list and chart", () => {
    // Prices that do not come to whole cents, so every rounding shows.
    const model = overview(CLOSED_NOVEMBER, {
      [A]: [[day("2026-12-03"), 10.70049]],
      [B]: [[day("2026-12-03"), 10.10049]],
    });
    const now = model.now;
    if (now === null) throw new Error("Expected figures");
    const sum = (figure: "value" | "gain" | "netInvested") =>
      model.funds.reduce((total, fund) => total + (fund.latest?.[figure] ?? 0), 0);
    expect(sum("value")).toBe(now.value);
    expect(sum("gain")).toBe(now.gain);
    expect(sum("netInvested")).toBe(now.invested);
    expect(model.marketValue?.stretches.at(-1)?.days.at(-1)?.cents).toBe(now.value);
    expect(shareSegments(model.funds).reduce((total, { share }) => total + share, 0)).toBeCloseTo(1);
    // Trends: the running month, by fund and as a bar, and the ends of the funds' lines.
    const month = monthChange(model, null);
    expect(month).toMatchObject({ label: "Month so far", gain: now.headline.current?.gain });
    expect(month?.rows.reduce((total, { gain }) => total + gain, 0)).toBe(now.headline.current?.gain);
    const dashboard = computeDashboard(model, "All");
    expect(dashboard.bars.at(-1)?.value).toBe((now.headline.current?.gain ?? 0) / 100);
    expect(dashboard.bars.at(-1)?.name).toMatchObject({ day: "2026-12-03", kind: "Market" });
    const ends = computeFundSeries(model, "All", "day")
      .filter(({ muted }) => muted !== true)
      .map(({ points }) => points.at(-1));
    // It stands on a published price, and says so.
    const market = { role: "estimate", detail: "Market" };
    expect(ends).toEqual(
      model.funds.map((fund) => ({
        time: utcMidnight(now.date),
        value: (fund.latest?.value ?? 0) / 100,
        ...market,
      })),
    );
  });
});
