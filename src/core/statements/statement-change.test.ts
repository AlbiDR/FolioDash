import { describe, expect, it } from "vitest";
import { type IsoDate, parseIsoDate } from "../values/iso-date";
import type { EuroCents } from "../values/money";
import type { Holding, LedgerState, Snapshot } from "../portfolio/ledger";
import { validateLedger } from "../portfolio/ledger";
import { amendStatement, amendStatements, changeStatement, historyBefore } from "./statement-change";

const A = "US0378331005";
const B = "AU0000XVGZA3";
const day = (text: string): IsoDate => {
  const parsed = parseIsoDate(text);
  if (parsed === null) throw new Error(text);
  return parsed;
};
const cents = (value: number) => value as EuroCents;
const JANUARY = day("2026-01-31");
const FEBRUARY = day("2026-02-28");
const MARCH = day("2026-03-31");

function holding(value: number, netInvested: number, action: Holding["action"], moneyIn = 0, moneyOut = 0): Holding {
  return {
    value: cents(value),
    netInvested: cents(netInvested),
    moneyIn: cents(moneyIn),
    moneyOut: cents(moneyOut),
    status: action === "Close" || action === "Closed" ? "closed" : "active",
    action,
    cashVerified: true,
    comment: "",
  };
}

function snapshot(date: IsoDate, holdings: Record<string, Holding>): Snapshot {
  const total = Object.values(holdings).reduce((sum, item) => sum + item.value, 0);
  return { date, fundsSubtotal: cents(total), holdings };
}

function ledger(snapshots: readonly Snapshot[]): LedgerState {
  const funds = [A, B].flatMap((isin) => {
    const first = snapshots.find((item) => isin in item.holdings);
    return first === undefined ? [] : [{ isin, name: isin, fullName: isin, firstDate: first.date }];
  });
  const state = { revision: "r1", funds, snapshots };
  expect(validateLedger(state, "valuation-date")).toEqual([]);
  return state;
}

/** A second fund is bought in February with 500, and 100 more goes into the first. */
const history = () =>
  ledger([
    snapshot(JANUARY, { [A]: holding(1100, 1000, "Start") }),
    snapshot(FEBRUARY, {
      [A]: holding(1250, 1100, "Keep", 100),
      [B]: holding(500, 500, "Add", 500),
    }),
    snapshot(MARCH, {
      [A]: holding(1300, 1100, "Keep"),
      [B]: holding(520, 500, "Keep"),
    }),
  ]);

function changed(result: ReturnType<typeof changeStatement>): LedgerState {
  if (!result.ok) throw new Error(result.message);
  return result.state;
}

describe("changing a saved statement", () => {
  it("counts a deleted month's money in the next one, so net invested stays the same", () => {
    const next = changed(changeStatement(history(), FEBRUARY, null, "r2"));
    expect(next.snapshots.map((item) => item.date)).toEqual([JANUARY, MARCH]);
    expect(next.snapshots[1]?.holdings[A]).toMatchObject({
      netInvested: 1100,
      moneyIn: 100,
      action: "Keep",
    });
    expect(next.snapshots[1]?.holdings[B]).toMatchObject({
      netInvested: 500,
      moneyIn: 500,
      action: "Add",
    });
    expect(next.funds.find((fund) => fund.isin === B)?.firstDate).toBe(MARCH);
  });

  it("makes the second statement the opening one when the first is deleted", () => {
    const next = changed(changeStatement(history(), JANUARY, null, "r2"));
    expect(next.snapshots[0]?.holdings[A]).toMatchObject({
      netInvested: 1100,
      moneyIn: 0,
      action: "Start",
    });
    expect(next.snapshots[0]?.holdings[B]).toMatchObject({
      netInvested: 500,
      moneyIn: 0,
      action: "Start",
    });
    expect(next.snapshots[1]?.holdings[B]).toMatchObject({
      netInvested: 500,
      action: "Keep",
    });
  });

  it("recalculates later net invested from a corrected amount", () => {
    const before = historyBefore(history(), 1);
    const corrected = ledger([
      ...before.snapshots,
      snapshot(FEBRUARY, {
        [A]: holding(1250, 1200, "Keep", 200),
        [B]: holding(500, 500, "Add", 500),
      }),
    ]);
    const next = changed(changeStatement(history(), FEBRUARY, corrected, "r2"));
    expect(next.snapshots[2]?.holdings[A]?.netInvested).toBe(1200);
    expect(next.snapshots[2]?.fundsSubtotal).toBe(1820);
  });

  it("refuses a correction that leaves out a fund a later statement lists", () => {
    const before = historyBefore(history(), 1);
    const corrected = ledger([...before.snapshots, snapshot(FEBRUARY, { [A]: holding(1250, 1100, "Keep", 100) })]);
    const result = changeStatement(history(), FEBRUARY, corrected, "r2");
    expect(result.ok ? "" : result.message).toContain("leaves out");
  });

  it("refuses a correction that sells a fund a later statement still holds", () => {
    const before = historyBefore(history(), 1);
    const corrected = ledger([
      ...before.snapshots,
      snapshot(FEBRUARY, {
        [A]: holding(0, -250, "Close", 0, 1250),
        [B]: holding(500, 500, "Add", 500),
      }),
    ]);
    expect(changeStatement(history(), FEBRUARY, corrected, "r2")).toMatchObject({ ok: false });
  });

  it("refuses a date that moves past the next statement", () => {
    const before = historyBefore(history(), 1);
    const corrected = ledger([
      ...before.snapshots,
      snapshot(day("2026-04-30"), {
        [A]: holding(1250, 1100, "Keep", 100),
        [B]: holding(500, 500, "Add", 500),
      }),
    ]);
    expect(changeStatement(history(), FEBRUARY, corrected, "r2")).toMatchObject({ ok: false });
  });

  /** The first fund is sold in February and stays sold in March. */
  const soldInFebruary = () =>
    ledger([
      snapshot(JANUARY, {
        [A]: holding(1100, 1000, "Start"),
        [B]: holding(500, 500, "Start"),
      }),
      snapshot(FEBRUARY, {
        [A]: holding(1250, 1000, "Keep"),
        [B]: holding(0, -20, "Close", 0, 520),
      }),
      snapshot(MARCH, {
        [A]: holding(1300, 1000, "Keep"),
        [B]: holding(0, -20, "Closed"),
      }),
    ]);

  it("moves a deleted month's sale to the next one", () => {
    const next = changed(changeStatement(soldInFebruary(), FEBRUARY, null, "r2"));
    expect(next.snapshots[1]?.holdings[B]).toMatchObject({
      action: "Close",
      moneyOut: 520,
      netInvested: -20,
    });
  });

  it("refuses a correction that keeps a fund the next statement shows as already sold", () => {
    const before = historyBefore(soldInFebruary(), 1);
    const corrected = ledger([
      ...before.snapshots,
      snapshot(FEBRUARY, {
        [A]: holding(1250, 1000, "Keep"),
        [B]: holding(500, 500, "Keep"),
      }),
    ]);
    const result = changeStatement(soldInFebruary(), FEBRUARY, corrected, "r2");
    expect(result.ok ? "" : result.message).toContain("already sold");
  });

  it("refuses a correction that records a later sale or purchase earlier, so money is never counted twice", () => {
    const opening = snapshot(JANUARY, { [A]: holding(1100, 1000, "Start") });
    const sold = ledger([
      opening,
      snapshot(FEBRUARY, { [A]: holding(1100, 1000, "Keep") }),
      snapshot(MARCH, { [A]: holding(0, -100, "Close", 0, 1100) }),
    ]);
    const soldSooner = ledger([opening, snapshot(FEBRUARY, { [A]: holding(0, -100, "Close", 0, 1100) })]);
    expect(changeStatement(sold, FEBRUARY, soldSooner, "r2")).toMatchObject({
      ok: false,
    });

    const bought = ledger([
      opening,
      snapshot(FEBRUARY, { [A]: holding(1100, 1000, "Keep") }),
      snapshot(MARCH, {
        [A]: holding(1100, 1000, "Keep"),
        [B]: holding(800, 800, "Add", 800),
      }),
    ]);
    const boughtSooner = ledger([
      opening,
      snapshot(FEBRUARY, {
        [A]: holding(1100, 1000, "Keep"),
        [B]: holding(800, 800, "Add", 800),
      }),
    ]);
    expect(changeStatement(bought, FEBRUARY, boughtSooner, "r2")).toMatchObject({ ok: false });
  });

  it("refuses to delete a sale that a later repurchase follows, so its result is not lost", () => {
    const rebought = ledger([
      snapshot(JANUARY, { [A]: holding(1100, 1000, "Start") }),
      snapshot(FEBRUARY, { [A]: holding(0, -500, "Close", 0, 1500) }),
      snapshot(MARCH, { [A]: holding(300, -200, "Reopen", 300) }),
    ]);
    expect(changeStatement(rebought, FEBRUARY, null, "r2")).toMatchObject({
      ok: false,
    });
  });
});

describe("correcting the money of a saved statement", () => {
  const paid = {
    isin: A,
    moneyIn: cents(200),
    moneyOut: cents(0),
    comment: "",
  };

  it("recalculates net invested on it and on every later one, and changes nothing else", () => {
    const before = history();
    const next = changed(amendStatement(before, FEBRUARY, paid, "r2"));
    expect(next.revision).toBe("r2");
    expect(next.snapshots[1]?.holdings[A]).toMatchObject({
      value: 1250,
      moneyIn: 200,
      netInvested: 1200,
    });
    expect(next.snapshots[2]?.holdings[A]).toMatchObject({
      value: 1300,
      netInvested: 1200,
      action: "Keep",
    });
    expect(next.snapshots[1]?.holdings[B]).toEqual(before.snapshots[1]?.holdings[B]);
    expect(next.snapshots[0]).toEqual(before.snapshots[0]);
    expect(next.funds).toEqual(before.funds);
  });

  it("records money taken out instead", () => {
    const next = changed(
      amendStatement(history(), FEBRUARY, { ...paid, moneyIn: cents(0), moneyOut: cents(300) }, "r2"),
    );
    expect(next.snapshots[2]?.holdings[A]?.netInvested).toBe(700);
  });

  it("refuses the first statement, a negative amount and a statement that is gone", () => {
    expect(amendStatement(history(), JANUARY, paid, "r2")).toMatchObject({
      ok: false,
    });
    expect(amendStatement(history(), FEBRUARY, { ...paid, moneyIn: cents(-1) }, "r2")).toMatchObject({ ok: false });
    expect(amendStatement(history(), day("2026-04-30"), paid, "r2")).toMatchObject({ ok: false });
  });

  it("asks what money from an already sold fund was, and takes no new money for it", () => {
    const sold = ledger([
      snapshot(JANUARY, { [A]: holding(1100, 1000, "Start") }),
      snapshot(FEBRUARY, { [A]: holding(0, -100, "Close", 0, 1100) }),
      snapshot(MARCH, { [A]: holding(0, -100, "Closed") }),
    ]);
    const late = {
      isin: A,
      moneyIn: cents(0),
      moneyOut: cents(5),
      comment: "",
    };
    expect(amendStatement(sold, MARCH, late, "r2")).toMatchObject({
      ok: false,
    });
    const explained = changed(amendStatement(sold, MARCH, { ...late, comment: " Late payment " }, "r2"));
    expect(explained.snapshots[2]?.holdings[A]).toMatchObject({
      netInvested: -105,
      comment: "Late payment",
    });
    expect(amendStatement(sold, MARCH, { ...late, moneyIn: cents(5) }, "r2")).toMatchObject({ ok: false });
  });

  it("corrects a value, moving the statement's subtotal with it and no other statement", () => {
    const before = history();
    const february = before.snapshots[1];
    const next = changed(amendStatement(before, FEBRUARY, { ...paid, moneyIn: cents(100), value: cents(1900) }, "r2"));
    expect(next.snapshots[1]?.holdings[A]).toMatchObject({ value: 1900, netInvested: 1100 });
    expect(next.snapshots[1]?.fundsSubtotal).toBe((february?.fundsSubtotal ?? 0) + 650);
    expect(next.snapshots[2]).toEqual(before.snapshots[2]);
  });

  it("corrects the value on the first statement, and leaves its opening balances", () => {
    const before = history();
    const opening = { isin: A, moneyIn: cents(0), moneyOut: cents(0), comment: "", value: cents(1150) };
    const next = changed(amendStatement(before, JANUARY, opening, "r2"));
    expect(next.snapshots[0]?.holdings[A]).toEqual({ ...before.snapshots[0]?.holdings[A], value: 1150 });
    expect(amendStatement(before, JANUARY, { ...opening, value: cents(-1) }, "r2")).toMatchObject({ ok: false });
  });

  it("corrects what had been paid in by the first statement, and every net invested after it", () => {
    const before = history();
    const opening = { isin: A, moneyIn: cents(0), moneyOut: cents(0), comment: "", openingNetInvested: cents(700) };
    const next = changed(amendStatement(before, JANUARY, opening, "r2"));
    expect(next.snapshots.map((each) => each.holdings[A]?.netInvested)).toEqual([700, 800, 800]);
    expect(next.snapshots[0]?.holdings[A]).toEqual({ ...before.snapshots[0]?.holdings[A], netInvested: 700 });
    expect(next.snapshots.map((each) => each.fundsSubtotal)).toEqual(
      before.snapshots.map((each) => each.fundsSubtotal),
    );
    expect(next.snapshots.map((each) => each.holdings[B])).toEqual(before.snapshots.map((each) => each.holdings[B]));
    // Entered by the person, it is no longer a figure worked out from others.
    const guessed = ledger([snapshot(JANUARY, { [A]: { ...holding(1100, 1000, "Start"), cashVerified: false } })]);
    expect(changed(amendStatement(guessed, JANUARY, opening, "r2")).snapshots[0]?.holdings[A]?.cashVerified).toBe(true);
  });

  it("carries a corrected opening amount through a later sale and purchase", () => {
    const state = ledger([
      snapshot(JANUARY, { [A]: holding(1100, 1000, "Start") }),
      snapshot(FEBRUARY, { [A]: holding(0, -100, "Close", 0, 1100) }),
      snapshot(MARCH, { [A]: holding(300, 200, "Reopen", 300) }),
    ]);
    const opening = { isin: A, moneyIn: cents(0), moneyOut: cents(0), comment: "", openingNetInvested: cents(1200) };
    const next = changed(amendStatement(state, JANUARY, opening, "r2"));
    expect(next.snapshots.map((each) => each.holdings[A]?.netInvested)).toEqual([1200, 100, 400]);
  });

  it("corrects the opening amount of a fund added to the first statement in the same change", () => {
    const only = ledger([snapshot(JANUARY, { [A]: holding(1100, 1000, "Start") })]);
    const add = { kind: "add", isin: B, name: "Second", moneyIn: cents(10), value: cents(90) } as const;
    const figure = { isin: B, moneyIn: cents(0), moneyOut: cents(0), comment: "", openingNetInvested: cents(80) };
    const next = changed(amendStatements(only, JANUARY, [figure], "r2", JANUARY, [add]));
    expect(next.snapshots[0]?.holdings[B]).toMatchObject({ action: "Start", netInvested: 80, value: 90 });
  });

  it("takes an opening amount only on the first statement, and only as whole cents", () => {
    const opening = { isin: A, moneyIn: cents(0), moneyOut: cents(0), comment: "", openingNetInvested: cents(700) };
    expect(amendStatement(history(), MARCH, opening, "r2")).toEqual({
      ok: false,
      message: "Only your first statement holds what had been paid in by then.",
    });
    expect(amendStatement(history(), JANUARY, { ...opening, openingNetInvested: cents(0.5) }, "r2")).toEqual({
      ok: false,
      message: "What had been paid in by then is not an amount.",
    });
    expect(amendStatement(history(), JANUARY, { ...opening, isin: B }, "r2")).toEqual({
      ok: false,
      message: "That fund is not on this statement.",
    });
  });

  it("corrects several funds as one change, or none of them if one does not fit", () => {
    const before = history();
    const other = before.snapshots[1]?.holdings[B];
    const second = { isin: B, moneyIn: other?.moneyIn ?? cents(0), moneyOut: other?.moneyOut ?? cents(0), comment: "" };
    const both = [{ ...paid }, { ...second, value: cents(7) }];
    const next = changed(amendStatements(before, FEBRUARY, both, "r2"));
    expect(next.snapshots[1]?.holdings[A]?.moneyIn).toBe(200);
    expect(next.snapshots[1]?.holdings[B]?.value).toBe(7);
    expect(amendStatements(before, FEBRUARY, [paid, { ...second, value: cents(-1) }], "r2")).toMatchObject({
      ok: false,
    });
    expect(amendStatements(before, FEBRUARY, [], "r2")).toMatchObject({ ok: false });
  });

  it("moves a statement to another date, but never past the one beside it", () => {
    const before = history();
    const later = parseIsoDate("2026-02-20") as IsoDate;
    const moved = changed(amendStatements(before, FEBRUARY, [], "r2", later));
    expect(moved.snapshots[1]?.date).toBe(later);
    expect(moved.snapshots[1]?.holdings).toEqual(before.snapshots[1]?.holdings);
    const first = before.snapshots[0]?.date as IsoDate;
    expect(amendStatements(before, FEBRUARY, [], "r2", first)).toMatchObject({ ok: false });
  });
});
