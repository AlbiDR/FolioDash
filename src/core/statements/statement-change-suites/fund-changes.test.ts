import { describe, expect, it } from "vitest";
import { command, date, euros, syntheticIsin } from "../../../../tests/fixtures/ledger-builders";
import { type LedgerState, validateLedger } from "../../portfolio/ledger";
import { nameFundId } from "../../values/isin";
import { type FundCommand, type StatementInput, applyImport, asDecided, isFundCommand } from "../import-plan";
import { type FundChange, amendStatements, decisionsFor } from "../statement-change";

const A = syntheticIsin("FUNDA");
const B = syntheticIsin("FUNDB");
const C = syntheticIsin("FUNDC");
const JANUARY = date("2026-01-31");
const FEBRUARY = date("2026-02-28");
const MARCH = date("2026-03-31");

function statement(...funds: readonly (readonly [string, number])[]): StatementInput {
  const listed = funds.map(([isin, value]) => ({ isin, name: `Fund ${isin}`, marketValue: euros(value) }));
  return { funds: listed, fundsSubtotal: euros(funds.reduce((total, [, value]) => total + value, 0)) };
}

function saved(state: LedgerState, on: typeof JANUARY, listed: StatementInput, commands: FundCommand[]): LedgerState {
  const applied = applyImport(state, listed, on, commands, `r-${on}`, "valuation-date");
  if (!applied.ok) throw new Error(applied.issues[0]?.message);
  return applied.state;
}

const opened = saved({ revision: "", funds: [], snapshots: [] }, JANUARY, statement([A, 1100], [B, 500]), [
  command(A, "Start", { openingNetInvested: euros(1000) }),
  command(B, "Start", { openingNetInvested: euros(400) }),
]);
/** A is held, B is sold, C is bought. */
const second = saved(opened, FEBRUARY, statement([A, 1200], [C, 300]), [
  command(A, "Keep", { moneyIn: euros(50) }),
  command(B, "Close", { moneyOut: euros(520) }),
  command(C, "Add", { moneyIn: euros(300) }),
]);
/** B stays sold; D reappears nowhere. */
const third = saved(second, MARCH, statement([A, 1250], [C, 310]), [
  command(A, "Keep"),
  command(B, "Closed"),
  command(C, "Keep"),
]);

const amend = (state: LedgerState, on: typeof JANUARY, ...changes: FundChange[]) =>
  amendStatements(state, on, [], "next", on, changes);

function done(state: LedgerState, on: typeof JANUARY, ...changes: FundChange[]): LedgerState {
  const result = amend(state, on, ...changes);
  if (!result.ok) throw new Error(result.message);
  expect(validateLedger(result.state, "valuation-date")).toEqual([]);
  return result.state;
}

function refusal(state: LedgerState, on: typeof JANUARY, ...changes: FundChange[]): string {
  const result = amend(state, on, ...changes);
  return result.ok ? "" : result.message;
}

const added: FundChange = { kind: "add", isin: "", name: " Missed fund ", moneyIn: euros(200), value: euros(210) };

describe("adding a fund the statement missed", () => {
  it("adds it as bought on the newest statement, under the identity typing it would give", () => {
    const next = done(third, MARCH, added);
    const id = nameFundId("Missed fund");
    expect(next.snapshots.at(-1)?.holdings[id]).toMatchObject({
      action: "Add",
      moneyIn: euros(200),
      netInvested: euros(200),
      value: euros(210),
    });
    expect(next.snapshots.at(-1)?.fundsSubtotal).toBe(euros(1770));
    expect(next.funds.at(-1)).toEqual({ isin: id, name: "Missed fund", fullName: "Missed fund", firstDate: MARCH });
  });

  it("starts it with an opening balance on the first statement", () => {
    const next = done(opened, JANUARY, added);
    expect(next.snapshots[0]?.holdings[nameFundId("Missed fund")]).toMatchObject({
      action: "Start",
      moneyIn: 0,
      netInvested: euros(200),
    });
  });

  it.each([
    [{ ...added, isin: "XS0000000000" }, "Enter a valid ISIN"],
    [{ ...added, name: " " }, "Enter a valid fund name."],
    [{ ...added, value: euros(-1) }, "A value cannot be negative."],
    [{ ...added, moneyIn: euros(-1) }, "Money in and out cannot be negative."],
    [{ ...added, isin: A }, "already on this statement"],
    [{ ...added, isin: B }, "was sold earlier. Choose that you bought it again."],
  ])("refuses %o", (change, sentence) => {
    expect(refusal(third, MARCH, change)).toContain(sentence);
  });

  it("takes a known name without an ISIN as that fund, however it is spaced or capitalized", () => {
    const named = (isin: string): FundChange => ({ ...added, name: `  fund   ${isin.toLowerCase()} ` });
    expect(refusal(third, MARCH, named(A))).toContain("is already on this statement.");
    expect(refusal(third, MARCH, named(B))).toContain("Choose that you bought it again.");
  });

  it("refuses one sold on the same statement", () => {
    expect(refusal(second, FEBRUARY, { ...added, isin: B })).toContain("Choose that you did not sell it.");
  });
});

describe("selling all of a fund", () => {
  it("closes it with what was got back", () => {
    const next = done(third, MARCH, { kind: "sold", isin: A, moneyOut: euros(1300) });
    expect(next.snapshots.at(-1)?.holdings[A]).toMatchObject({
      action: "Close",
      status: "closed",
      value: 0,
      moneyOut: euros(1300),
      netInvested: euros(-250),
    });
    expect(next.snapshots.at(-1)?.fundsSubtotal).toBe(euros(310));
  });

  it("refuses a fund sold before, bought here, or not there", () => {
    const sold = { kind: "sold", moneyOut: euros(1) } as const;
    expect(refusal(third, MARCH, { ...sold, isin: B })).toContain("is already sold.");
    expect(refusal(second, FEBRUARY, { ...sold, isin: C })).toContain("was bought on this statement");
    expect(refusal(third, MARCH, { ...sold, isin: nameFundId("x") })).toBe("That fund is not on this statement.");
    expect(refusal(third, MARCH, { ...sold, isin: A, moneyOut: euros(-1) })).toContain("cannot be negative");
  });
});

describe("undoing a sale", () => {
  it("keeps the fund at its value, without what was got back", () => {
    const next = done(second, FEBRUARY, { kind: "kept", isin: B, value: euros(530) });
    expect(next.snapshots.at(-1)?.holdings[B]).toMatchObject({
      action: "Keep",
      status: "active",
      value: euros(530),
      moneyOut: 0,
      netInvested: euros(400),
    });
  });

  it("refuses a fund still held or sold on an earlier statement", () => {
    const kept = { kind: "kept", value: euros(1) } as const;
    expect(refusal(third, MARCH, { ...kept, isin: A })).toContain("is not recorded as sold");
    expect(refusal(third, MARCH, { ...kept, isin: B })).toContain("Choose that you bought it again.");
  });
});

describe("buying a sold fund again", () => {
  it("reopens it on the newest statement", () => {
    const next = done(third, MARCH, { kind: "rebought", isin: B, value: euros(90), moneyIn: euros(100) });
    expect(next.snapshots.at(-1)?.holdings[B]).toMatchObject({
      action: "Reopen",
      status: "active",
      value: euros(90),
      netInvested: euros(-20),
    });
  });

  it("refuses a fund that is held or was sold on this statement", () => {
    const again = { kind: "rebought", value: euros(1), moneyIn: euros(1) } as const;
    expect(refusal(third, MARCH, { ...again, isin: A })).toContain("is already held.");
    expect(refusal(second, FEBRUARY, { ...again, isin: B })).toContain("Choose that you did not sell it.");
  });
});

describe("taking a fund off the statement", () => {
  it("removes one first bought here from the history", () => {
    const next = done(second, FEBRUARY, { kind: "remove", isin: C });
    expect(Object.keys(next.snapshots.at(-1)?.holdings ?? {})).toEqual([A, B]);
    expect(next.funds.map((fund) => fund.isin)).toEqual([A, B]);
  });

  it("refuses one held earlier, and the last one of a statement", () => {
    expect(refusal(third, MARCH, { kind: "remove", isin: C })).toContain("was already on an earlier statement");
    expect(refusal(opened, JANUARY, { kind: "remove", isin: A }, { kind: "remove", isin: B })).toContain(
      "is the only fund held on this statement, so it has to stay on it.",
    );
  });
});

describe("what does not fit a statement", () => {
  it("adds, sells, keeps and buys again on the newest statement only", () => {
    for (const change of [
      added,
      { kind: "sold", isin: A, moneyOut: euros(1) },
      { kind: "kept", isin: B, value: euros(1) },
      { kind: "rebought", isin: B, value: euros(1), moneyIn: euros(1) },
    ] as const)
      expect(refusal(third, FEBRUARY, change)).toBe("To add or sell a fund, edit your newest statement.");
    expect(refusal(third, date("2026-04-30"), added)).toBe("That statement is no longer saved.");
  });

  it("cannot sell or buy again on the first statement", () => {
    expect(refusal(opened, JANUARY, { kind: "sold", isin: A, moneyOut: euros(1) })).toContain("Your first statement");
  });

  it("saves several changes, a corrected figure and a new date as one, or none", () => {
    const changes: FundChange[] = [added, { kind: "sold", isin: A, moneyOut: euros(1300) }];
    const figures = [{ isin: C, value: euros(320), moneyIn: euros(0), moneyOut: euros(0), comment: "" }];
    const result = amendStatements(third, MARCH, figures, "next", date("2026-04-01"), changes);
    if (!result.ok) throw new Error(result.message);
    expect(result.state.snapshots.at(-1)?.date).toBe("2026-04-01");
    expect(result.state.funds.at(-1)?.firstDate).toBe("2026-04-01");
    expect(result.state.snapshots.at(-1)?.fundsSubtotal).toBe(euros(530));
    expect(amendStatements(third, MARCH, figures, "next", FEBRUARY, changes)).toMatchObject({ ok: false });
  });
});

describe("replaying a kept statement changed by hand", () => {
  const listed = statement([A, 1200], [C, 300]);
  const base = decisionsFor(second.snapshots[1] ?? expect.fail("february"), []);

  it("takes a fund the statement leaves out, and drops one it lists", () => {
    const commands: FundCommand[] = [
      ...base.filter((each) => each.isin !== C),
      command(C, "Add", { byHand: "left-out" }),
      command(nameFundId("x"), "Add", { byHand: "listed", correctedValue: euros(7), name: "x" }),
    ];
    const decided = asDecided(listed, commands);
    expect(decided.statement.funds.map((fund) => [fund.isin, fund.marketValue])).toEqual([
      [A, euros(1200)],
      [nameFundId("x"), euros(7)],
    ]);
    expect(decided.statement.fundsSubtotal).toBe(euros(1207));
    expect(decided.commands.map((each) => each.isin)).not.toContain(C);
  });

  it("keeps what was done by hand when the decisions are described again", () => {
    const without = done(second, FEBRUARY, { kind: "remove", isin: C }).snapshots.at(-1) ?? expect.fail("none");
    const marked = [...base.filter((each) => each.isin !== C), command(C, "Add", { byHand: "left-out" })];
    expect(decisionsFor(without, marked).find((each) => each.isin === C)?.byHand).toBe("left-out");
    const back = second.snapshots[1] ?? expect.fail("february");
    expect(decisionsFor(back, marked).find((each) => each.isin === C)).toMatchObject({
      byHand: "listed",
      correctedValue: euros(300),
    });
  });

  it("reads only the two marks it knows", () => {
    expect(isFundCommand(command(A, "Keep", { byHand: "listed" }))).toBe(true);
    expect(isFundCommand({ ...command(A, "Keep"), byHand: "other" })).toBe(false);
  });
});
