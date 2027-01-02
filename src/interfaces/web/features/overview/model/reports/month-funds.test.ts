import { describe, expect, it } from "vitest";
import {
  command,
  date,
  euros,
  fundStatement,
  syntheticIsin,
} from "../../../../../../../tests/fixtures/ledger-builders";
import { EMPTY_LEDGER, type LedgerState } from "../../../../../../core/portfolio/ledger";
import { type FundCommand, applyImport } from "../../../../../../core/statements/import-plan";
import { demoLedger } from "../../../../app/demo/demo-portfolio";
import { overviewFromLedger } from "../../../../app/session/overview-from-ledger";
import type { OverviewModel } from "../overview-model";
import { type MonthOrder, monthFunds } from "./month-funds";

const [A, B, C] = ["FUNDA", "FUNDB", "FUNDC"].map(syntheticIsin) as [string, string, string];

function save(
  state: LedgerState,
  day: string,
  funds: readonly (readonly [string, number])[],
  commands: readonly FundCommand[],
): LedgerState {
  const applied = applyImport(state, fundStatement(funds), date(day), commands, `r-${day}`, "valuation-date");
  if (!applied.ok) throw new Error(applied.issues[0]?.message);
  return applied.state;
}

/** January opens with A and B; C is bought in February, where A is partly sold and added to; B is sold in March; nothing moves in April. */
const LEDGER = (() => {
  const funds = (a: number, c: number) => [[A, a] as const, [C, c] as const];
  let state = save(
    EMPTY_LEDGER,
    "2026-01-31",
    [
      [A, 1000],
      [B, 500],
    ],
    [command(A, "Start", { openingNetInvested: euros(900) }), command(B, "Start", { openingNetInvested: euros(0) })],
  );
  state = save(
    state,
    "2026-02-28",
    [
      [A, 950],
      [B, 510],
      [C, 300],
    ],
    [
      command(A, "Keep", { moneyIn: euros(100), moneyOut: euros(170) }),
      command(B, "Keep"),
      command(C, "Add", { moneyIn: euros(290) }),
    ],
  );
  state = save(state, "2026-03-31", funds(900, 306), [
    command(A, "Keep"),
    command(B, "Close", { moneyOut: euros(530) }),
    command(C, "Keep"),
  ]);
  return save(state, "2026-04-30", funds(909, 312), [command(A, "Keep"), command(B, "Closed"), command(C, "Keep")]);
})();

const MODEL = overviewFromLedger(LEDGER, "recorded");
const monthsOf = (model: OverviewModel) => model.now?.months ?? [];

function shown(index: number, order: MonthOrder = "") {
  const months = monthsOf(MODEL);
  const month = months[index];
  if (month === undefined) throw new Error("no such month");
  return monthFunds(MODEL.funds, month, {
    before: months[index - 1],
    running: false,
    order,
  });
}
const money = (index: number) =>
  Object.fromEntries(
    [...shown(index).listed, ...shown(index).earlier].map(({ isin, lines }) => [
      isin,
      [lines?.money.words[0], lines?.money.cents],
    ]),
  );

describe("the money of a month", () => {
  it("says what was there on the first statement, and nothing paid for a fund that had nothing", () => {
    expect(money(0)).toEqual({
      [A]: ["Put in by then", 90000],
      [B]: ["You paid", 0],
    });
  });
  it("says what was paid, and what was left of money both ways", () => {
    expect(money(1)).toEqual({
      [A]: ["You received, net", 7000],
      [B]: ["You paid", 0],
      [C]: ["You paid", 29000],
    });
  });
  it("says what a sale gave", () => {
    expect(money(2)[B]).toEqual(["You received", 53000]);
  });
  it("adds up to the change in net invested, in every month of the samples", () => {
    for (const sample of ["typical", "long", "many"] as const) {
      const months = monthsOf(overviewFromLedger(demoLedger(sample), "demo"));
      expect(months.length).toBeGreaterThan(5);
      months.forEach((month, index) => {
        const moved = month.funds.reduce((sum, fund) => sum + (fund.money?.change ?? Number.NaN), 0);
        expect(moved, `${sample} ${month.date}`).toBe(month.invested - (months[index - 1]?.invested ?? 0));
      });
    }
  });
});

it("keeps a fund among the others in the month it is sold, and apart from then on", () => {
  const march = shown(2);
  expect([march.listed.map(({ isin }) => isin), march.earlier, march.held, march.closed]).toEqual([
    [A, C, B],
    [],
    2,
    1,
  ]);
  const april = shown(3);
  expect(april.listed.map(({ isin }) => isin)).toEqual([A, C]);
  expect(april.earlier.map(({ isin }) => isin)).toEqual([B]);
  // It had no part in the month, so it says nothing of it.
  expect(april.earlier[0]?.lines?.change).toBeUndefined();
  expect([april.held, april.closed]).toEqual([2, 0]);
});

it("lists every fund of a statement that is edited, where no month before is given", () => {
  const april = monthsOf(MODEL)[3];
  if (april === undefined) throw new Error("no April");
  const { listed, earlier } = monthFunds(MODEL.funds, april, {
    running: false,
    order: "",
  });
  expect(listed.map(({ isin }) => isin)).toEqual([A, C, B]);
  expect(earlier).toEqual([]);
});

it("orders by the larger change, up or down, and keeps what was sold last", () => {
  // March: A lost 50, C gained 6, and B, which was sold, gained 20.
  expect(shown(2).listed.map(({ lines }) => lines?.change?.cents)).toEqual([-5000, 600, 2000]);
  expect(shown(2, "amount").listed.map(({ isin }) => isin)).toEqual([A, C, B]);
  // April: A gained 9 (1%), C gained 6 (almost 2%).
  expect(shown(3, "amount").listed.map(({ isin }) => isin)).toEqual([A, C]);
  expect(shown(3, "percentage").listed.map(({ isin }) => isin)).toEqual([C, A]);
  // February: C was bought in it, so it has no percentage and comes last.
  expect(shown(1, "percentage").listed.at(-1)?.isin).toBe(C);
});

it("calls the change of a month that is not over so far", () => {
  const [month] = monthsOf(MODEL).slice(-1);
  if (month === undefined) throw new Error("no month");
  const words = (running: boolean) =>
    monthFunds(MODEL.funds, month, { running, order: "" }).listed[0]?.lines?.change?.words[0];
  expect([words(false), words(true)]).toEqual(["Month on month", "Month so far"]);
});
