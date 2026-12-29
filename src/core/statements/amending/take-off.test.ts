import { describe, expect, it } from "vitest";
import { command, date, euros, fundStatement, syntheticIsin } from "../../../../tests/fixtures/ledger-builders";
import { EMPTY_LEDGER, type LedgerState, validateLedger } from "../../portfolio/ledger";
import { computeMetrics } from "../../portfolio/metrics";
import { type FundCommand, applyImport } from "../import-plan";
import { amendStatements, changeStatement } from "../statement-change";
import { takingOff } from "./take-off";

const A = syntheticIsin("FUNDA");
const B = syntheticIsin("FUNDB");
const C = syntheticIsin("FUNDC");
const D = syntheticIsin("FUNDD");
const [JANUARY, FEBRUARY, MARCH, APRIL, MAY] = [
  date("2026-01-31"),
  date("2026-02-28"),
  date("2026-03-31"),
  date("2026-04-30"),
  date("2026-05-31"),
] as const;

function historyOf(
  ...months: readonly (readonly [typeof JANUARY, readonly (readonly [string, number])[], readonly FundCommand[]])[]
): LedgerState {
  return months.reduce<LedgerState>((state, [on, listed, commands]) => {
    const applied = applyImport(state, fundStatement(listed), on, commands, `r-${on}`, "valuation-date");
    if (!applied.ok) throw new Error(applied.issues[0]?.message);
    return applied.state;
  }, EMPTY_LEDGER);
}

const start = (isin: string, paid: number) => command(isin, "Start", { openingNetInvested: euros(paid) });

/** B starts with the history, gets money in February, is sold in April and bought again in May. C and D start in February. */
const long = historyOf(
  [
    JANUARY,
    [
      [A, 1100],
      [B, 500],
    ],
    [start(A, 1000), start(B, 400)],
  ],
  [
    FEBRUARY,
    [
      [A, 1200],
      [B, 560],
      [C, 300],
      [D, 80],
    ],
    [
      command(A, "Keep"),
      command(B, "Keep", { moneyIn: euros(50) }),
      command(C, "Add", { moneyIn: euros(290), comment: "Transfer" }),
      command(D, "Add", { moneyIn: euros(75) }),
    ],
  ],
  [
    MARCH,
    [
      [A, 1250],
      [B, 570],
      [C, 330],
      [D, 82],
    ],
    [
      command(A, "Keep"),
      command(B, "Keep"),
      command(C, "Keep", { moneyIn: euros(20), moneyOut: euros(5) }),
      command(D, "Keep"),
    ],
  ],
  [
    APRIL,
    [
      [A, 1260],
      [C, 340],
      [D, 84],
    ],
    [command(A, "Keep"), command(B, "Close", { moneyOut: euros(580) }), command(C, "Keep"), command(D, "Keep")],
  ],
  [
    MAY,
    [
      [A, 1270],
      [B, 200],
      [C, 350],
      [D, 86],
    ],
    [command(A, "Keep"), command(B, "Reopen", { moneyIn: euros(190) }), command(C, "Keep"), command(D, "Keep")],
  ],
);

const off = (state: LedgerState, on: typeof JANUARY, ...isins: readonly string[]) =>
  amendStatements(
    state,
    on,
    [],
    "next",
    on,
    isins.map((isin) => ({ kind: "remove", isin })),
  );

function done(state: LedgerState, on: typeof JANUARY, ...isins: readonly string[]): LedgerState {
  const result = off(state, on, ...isins);
  if (!result.ok) throw new Error(result.message);
  expect(validateLedger(result.state, "valuation-date")).toEqual([]);
  return result.state;
}

describe("taking a fund off the older statement that is the first to list it", () => {
  it("starts it at the next statement, with its money, its words and every later figure unchanged", () => {
    const next = done(long, FEBRUARY, C);
    expect(next.snapshots[1]?.holdings[C]).toBeUndefined();
    expect(next.snapshots[1]?.fundsSubtotal).toBe(euros(1840));
    expect(next.snapshots[2]?.holdings[C]).toEqual({
      ...long.snapshots[2]?.holdings[C],
      action: "Add",
      moneyIn: euros(310),
      comment: "Transfer",
    });
    expect(next.snapshots.slice(3)).toEqual(long.snapshots.slice(3));
    expect(next.snapshots[0]).toEqual(long.snapshots[0]);
    for (const isin of [A, B, D])
      expect(next.snapshots.map((each) => each.holdings[isin])).toEqual(
        long.snapshots.map((each) => each.holdings[isin]),
      );
  });

  it("moves the money exactly as deleting the whole statement does", () => {
    const deleted = changeStatement(long, FEBRUARY, null, "next");
    if (!deleted.ok) throw new Error(deleted.message);
    expect(done(long, FEBRUARY, C).snapshots[2]?.holdings[C]).toEqual(deleted.state.snapshots[1]?.holdings[C]);
  });

  it("keeps the funds in the order they start, so a later change still finds what comes before it", () => {
    const next = done(long, FEBRUARY, C);
    expect(next.funds.map((fund) => [fund.isin, fund.firstDate])).toEqual([
      [A, JANUARY],
      [B, JANUARY],
      [D, FEBRUARY],
      [C, MARCH],
    ]);
  });

  it("counts an opening balance as paid in at the next statement, through a later sale and purchase", () => {
    const next = done(long, JANUARY, B);
    expect(Object.keys(next.snapshots[0]?.holdings ?? {})).toEqual([A]);
    expect(next.snapshots[1]?.holdings[B]).toMatchObject({
      action: "Add",
      moneyIn: euros(450),
      moneyOut: 0,
      netInvested: euros(450),
    });
    expect(next.snapshots.slice(2)).toEqual(long.snapshots.slice(2));
  });

  it("counts an opening balance below zero as taken out", () => {
    const state = historyOf(
      [
        JANUARY,
        [
          [A, 1100],
          [B, 500],
        ],
        [start(A, 1000), start(B, -40)],
      ],
      [
        FEBRUARY,
        [
          [A, 1100],
          [B, 500],
        ],
        [command(A, "Keep"), command(B, "Keep")],
      ],
    );
    expect(takingOff(state, JANUARY, B)).toMatchObject({ moneyIn: 0, moneyOut: euros(40) });
    expect(done(state, JANUARY, B).snapshots[1]?.holdings[B]).toMatchObject({
      moneyIn: 0,
      moneyOut: euros(40),
      netInvested: euros(-40),
    });
  });

  it("takes several off at once, and one off again from the statement it moved to", () => {
    const next = done(done(long, FEBRUARY, C, D), MARCH, C);
    expect(next.funds.find((fund) => fund.isin === C)?.firstDate).toBe(APRIL);
    expect(next.funds.find((fund) => fund.isin === D)?.firstDate).toBe(MARCH);
    expect(next.snapshots[3]?.holdings[C]).toMatchObject({ moneyIn: euros(310), moneyOut: euros(5) });
  });

  it("goes with a corrected figure and a new date as one change", () => {
    const figures = [{ isin: A, value: euros(1210), moneyIn: euros(10), moneyOut: euros(0), comment: "" }];
    const moved = date("2026-02-20");
    const result = amendStatements(long, FEBRUARY, figures, "next", moved, [{ kind: "remove", isin: C }]);
    if (!result.ok) throw new Error(result.message);
    expect(result.state.snapshots[1]).toMatchObject({ date: moved, fundsSubtotal: euros(1850) });
    expect(result.state.funds.map((fund) => fund.firstDate)).toEqual([JANUARY, JANUARY, moved, MARCH]);
  });
});

describe("what taking a fund off would do, said beforehand", () => {
  it("says where the fund starts then and what money moves", () => {
    expect(takingOff(long, FEBRUARY, C)).toEqual({
      outcome: "starts-later",
      on: MARCH,
      moneyIn: euros(290),
      moneyOut: 0,
    });
    expect(takingOff(long, JANUARY, B)).toMatchObject({ on: FEBRUARY, moneyIn: euros(400) });
  });

  it("says when nothing of the fund is left", () => {
    const newest = { ...long, funds: long.funds, snapshots: long.snapshots.slice(0, 2) };
    expect(takingOff(newest, FEBRUARY, C)).toEqual({ outcome: "leaves-history", moneyIn: euros(290), moneyOut: 0 });
    expect(done(newest, FEBRUARY, C).funds.map((fund) => fund.isin)).toEqual([A, B, D]);
  });

  it.each([
    ["listed-before", long, MARCH, C, "was already on an earlier statement, so it cannot be taken off this one."],
    ["not-listed", long, JANUARY, C, "That fund is not on this statement."],
    ["not-listed", long, date("2026-06-30"), C, "That fund is not on this statement."],
    [
      "sold-next",
      done(done(long, JANUARY, B), FEBRUARY, B),
      MARCH,
      B,
      "was sold on your next statement, 30 April 2026",
    ],
    ["only-fund", done(long, JANUARY, B), JANUARY, A, "is the only fund held on this statement"],
  ] as const)("refuses: %s", (why, state, on, isin, sentence) => {
    const said = takingOff(state, on, isin);
    expect(said).toMatchObject({ outcome: "refused", why });
    expect(said.outcome === "refused" ? said.message : "").toContain(sentence);
    expect(off(state, on, isin).ok).toBe(false);
  });
});

describe("a statement whose other funds are sold", () => {
  const january = [JANUARY, [[A, 1100]], [start(A, 1000)]] as const;
  const february = [
    FEBRUARY,
    [[B, 500]],
    [command(A, "Close", { moneyOut: euros(1200) }), command(B, "Add", { moneyIn: euros(480) })],
  ] as const;
  const kept = [APRIL, [[B, 510]], [command(A, "Closed"), command(B, "Keep")]] as const;

  it("keeps the only fund held where the others were sold earlier, so no statement is left holding nothing", () => {
    const sold = historyOf(
      [
        JANUARY,
        [
          [A, 1100],
          [C, 50],
        ],
        [start(A, 1000), start(C, 40)],
      ],
      [FEBRUARY, [[C, 55]], [command(A, "Close", { moneyOut: euros(1200) }), command(C, "Keep")]],
      [
        MARCH,
        [[B, 500]],
        [
          command(A, "Closed"),
          command(C, "Close", { moneyOut: euros(60) }),
          command(B, "Add", { moneyIn: euros(480) }),
        ],
      ],
      [APRIL, [[B, 510]], [command(A, "Closed"), command(C, "Closed"), command(B, "Keep")]],
    );
    // B moves to April, where nothing else is held any more: from there it cannot be taken off, newest or not.
    const later = done(sold, MARCH, B);
    expect(takingOff(later, APRIL, B)).toMatchObject({ outcome: "refused", why: "only-fund" });
    expect(off(later, APRIL, B).ok).toBe(false);
    const further = applyImport(
      later,
      fundStatement([[B, 520]]),
      MAY,
      [command(A, "Closed"), command(C, "Closed"), command(B, "Keep")],
      "r-may",
      "valuation-date",
    );
    if (!further.ok) throw new Error(further.issues[0]?.message);
    expect(takingOff(further.state, APRIL, B)).toMatchObject({ outcome: "refused", why: "only-fund" });
  });

  it("still takes a fund off the statement that records the sale of the others", () => {
    const next = done(historyOf(january, february, kept), FEBRUARY, B);
    expect(next.snapshots[1]).toMatchObject({ fundsSubtotal: 0, holdings: { [A]: { action: "Close" } } });
    expect(next.snapshots[2]?.holdings[B]).toMatchObject({ action: "Add", moneyIn: euros(480) });
  });
});

it("leaves what a sold fund's gain is measured against unchanged when its opening amount was below zero", () => {
  const state = historyOf(
    [
      JANUARY,
      [
        [A, 100],
        [B, 500],
      ],
      [start(A, -50), start(B, 400)],
    ],
    [
      FEBRUARY,
      [
        [A, 320],
        [B, 500],
      ],
      [command(A, "Keep", { moneyIn: euros(200) }), command(B, "Keep")],
    ],
    [MARCH, [[B, 500]], [command(A, "Close", { moneyOut: euros(1300) }), command(B, "Keep")]],
  );
  // 200 paid in. Net invested -50 + 200 - 1300 = -1150, so a gain of 1150 on 200.
  for (const ledger of [state, done(state, JANUARY, A)])
    expect(computeMetrics(ledger).at(-1)?.funds[A]).toMatchObject({
      totalInvested: euros(200),
      gain: euros(1150),
      gainPercent: 5.75,
    });
});
