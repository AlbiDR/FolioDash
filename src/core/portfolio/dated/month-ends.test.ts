import { describe, expect, it } from "vitest";
import { command, date, euros, syntheticIsin } from "../../../../tests/fixtures/ledger-builders";
import type { PricedHolding } from "../../prices/market-days";
import { applyImport } from "../../statements/import-plan";
import { EMPTY_LEDGER, type LedgerState } from "../ledger";
import { isMonthEnd, withMonthEnds } from "./month-ends";
import { computePeriodCloseMetrics } from "../period-close";

const A = syntheticIsin("FUNDA");
type Entry = readonly [on: string, value: number, paidIn?: number];
type Prices = readonly (readonly [on: string, price: number])[];

/** One fund of ten shares, opened with 900 invested, at each statement. */
function history(entries: readonly Entry[], prices: Prices = [], newest: string | null = null) {
  let state: LedgerState = EMPTY_LEDGER;
  entries.forEach(([on, value, paidIn = 0], index) => {
    const marketValue = euros(value);
    const next = applyImport(
      state,
      { funds: [{ isin: A, name: "Fund A", marketValue }], fundsSubtotal: marketValue },
      date(on),
      [
        index === 0
          ? command(A, "Start", { openingNetInvested: euros(900) })
          : command(A, "Keep", { moneyIn: euros(paidIn) }),
      ],
      on,
    );
    if (!next.ok) throw new Error(JSON.stringify(next.issues));
    state = next.state;
  });
  const fund: PricedHolding = {
    values: state.snapshots.map((snapshot) => snapshot.holdings[A]?.value ?? null),
    netInvested: state.snapshots.map((snapshot) => snapshot.holdings[A]?.netInvested ?? null),
    units: entries.map(() => "10"),
    prices: prices.map(([on, price]) => [date(on), price]),
  };
  const whole = withMonthEnds(state, [fund], newest === null ? null : date(newest));
  return { ...whole, rows: computePeriodCloseMetrics(whole.state, whole.months), saved: state };
}
const closes = (rows: ReturnType<typeof history>["rows"]) =>
  rows.map(({ date: on, total, monthlyGain }) => [on, total / 100, monthlyGain === null ? null : monthlyGain / 100]);

describe("the exact end of every month", () => {
  it("is the statement of that day, whatever the price says", () => {
    const { rows, added } = history(
      [
        ["2026-09-30", 1000],
        ["2026-10-31", 1050],
        ["2026-11-10", 1060],
      ],
      [["2026-10-31", 999]],
    );
    expect(closes(rows)).toEqual([
      ["2026-09-30", 1000, null],
      ["2026-10-31", 1050, 50],
      ["2026-11-10", 1060, 10],
    ]);
    expect(added.size).toBe(0);
  });

  it("is that day's published price where there is no statement, and the early statement after it opens the next month", () => {
    const { rows, added } = history(
      [
        ["2026-10-31", 1000],
        ["2026-12-01", 1100],
      ],
      [
        ["2026-11-27", 105],
        ["2026-11-30", 108],
      ],
    );
    // Ten shares at 108,00 are 1080,00, so November made 80,00 and the one day of December 20,00.
    expect(closes(rows)).toEqual([
      ["2026-10-31", 1000, null],
      ["2026-11-30", 1080, 80],
      ["2026-12-01", 1100, 20],
    ]);
    expect(added.get(date("2026-11-30"))).toEqual({ priced: 1, held: 1 });
  });

  it("is an estimate between the nearest values where nothing is known that day", () => {
    // Saturday 31 January: one day of three from Friday's 1030,00 to Monday's 1060,00.
    const weekend = history(
      [
        ["2025-12-31", 1000],
        ["2026-02-10", 1100],
      ],
      [
        ["2026-01-30", 103],
        ["2026-02-02", 106],
      ],
    );
    expect(closes(weekend.rows)).toContainEqual(["2026-01-31", 1040, 40]);
    expect(weekend.added.get(date("2026-01-31"))).toEqual({ priced: 0, held: 1 });
    // Without any price: ten days of thirty from 1000,00 to 1030,00.
    const plain = history([
      ["2026-09-20", 1000],
      ["2026-10-20", 1030],
    ]);
    expect(closes(plain.rows)).toEqual([
      ["2026-09-30", 1010, null],
      ["2026-10-20", 1030, 20],
    ]);
  });

  it("fills a month that has no statement at all", () => {
    const { rows } = history([
      ["2026-09-30", 1000],
      ["2026-11-30", 1061],
    ]);
    expect(closes(rows)).toEqual([
      ["2026-09-30", 1000, null],
      ["2026-10-31", 1031, 31],
      ["2026-11-30", 1061, 30],
    ]);
  });

  it("counts money at the statement that records it, so none of it is a gain", () => {
    // 500,00 was paid in by 10 November: the market made 30,00 in thirty days, twenty-one of them in October.
    const { rows } = history([
      ["2026-10-10", 1000],
      ["2026-11-09", 1530, 500],
    ]);
    expect(closes(rows)).toEqual([
      ["2026-10-31", 1021, null],
      ["2026-11-09", 1530, 9],
    ]);
  });

  it("leaves a month open until something is known on its last day or after it", () => {
    const entries: readonly Entry[] = [["2026-11-30", 1000]];
    const prices: Prices = [
      ["2026-12-30", 103],
      ["2027-01-04", 106],
    ];
    expect(history(entries, prices.slice(0, 1), "2026-12-30").added.size).toBe(0);
    const over = history(entries, prices, "2027-01-04");
    expect([...over.added.keys()]).toEqual(["2026-12-31"]);
  });

  it("adds up to the same gain as the statements, and leaves the saved history as it was", () => {
    const { rows, saved } = history([
      ["2026-08-31", 1000],
      ["2026-09-17", 980],
      ["2026-11-03", 1111],
    ]);
    expect(rows.reduce((sum, { monthlyGain }) => sum + (monthlyGain ?? 0), 0)).toBe(111_00);
    expect(saved.snapshots).toHaveLength(3);
  });

  it("knows the last day of every month", () => {
    expect(["2024-02-29", "2025-02-28", "2026-12-31"].map((on) => isMonthEnd(date(on)))).toEqual([true, true, true]);
    expect(["2024-02-28", "2026-12-30"].map((on) => isMonthEnd(date(on)))).toEqual([false, false]);
  });
});
