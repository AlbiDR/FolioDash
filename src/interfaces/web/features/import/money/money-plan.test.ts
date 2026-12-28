import { describe, expect, it } from "vitest";
import { command, date, euros, fundStatement, syntheticIsin } from "../../../../../../tests/fixtures/ledger-builders";
import type { StatementUnits } from "../../../../../core/portfolio/share-price";
import { EMPTY_LEDGER, type LedgerState } from "../../../../../core/portfolio/ledger";
import { applyImport } from "../../../../../core/statements/import-plan";
import { EMPTY_DRAFT, type MoneyDraft, type MoneyEntry, type MoneyPlan, fundKey, planMoney } from "./money-plan";

const A = syntheticIsin("FUNDA");
const B = syntheticIsin("FUNDB");
/** Of one fund: its value, its shares and what one cost. A count or a cost left out is one the file does not give. */
type Listed = readonly [value: number, shares?: string, cost?: string];

function entry(day: string, funds: Readonly<Record<string, Listed>>, extra: Partial<MoneyEntry["statement"]> = {}) {
  const listed = Object.entries(funds);
  const texts = (at: 1 | 2): Record<string, string> =>
    Object.fromEntries(listed.flatMap(([isin, fund]) => (fund[at] === undefined ? [] : [[isin, fund[at]]])));
  return {
    id: day,
    date: date(day),
    statement: {
      ...fundStatement(listed.map(([isin, [value]]) => [isin, value])),
      categories: [],
      total: null,
      adjustments: [],
      shares: { units: texts(1), costs: texts(2) },
      ...extra,
    },
  } satisfies MoneyEntry;
}
const plan = (
  entries: readonly MoneyEntry[],
  draft: Partial<MoneyDraft> = {},
  base = EMPTY_LEDGER,
  units: StatementUnits[] = [],
) => planMoney(base, units, entries, { ...EMPTY_DRAFT, ...draft });
const fund = (made: MoneyPlan, day: string, isin: string) => {
  const found = made.statements.find((item) => item.entry.id === day)?.funds.find((item) => item.row.isin === isin);
  if (found === undefined) throw new Error(`No ${isin} on ${day}.`);
  return found;
};
/** The history the plan's decisions make, as the import records it. */
function recorded(made: MoneyPlan, base = EMPTY_LEDGER): LedgerState {
  return made.statements.reduce((state, { entry: { date: day, statement }, commands }) => {
    const next = applyImport(state, statement, day, commands, "synthetic", "valuation-date");
    if (!next.ok) throw new Error(JSON.stringify(next.issues));
    return next.state;
  }, base);
}
const invested = (state: LedgerState, isin: string) => state.snapshots.map((item) => item.holdings[isin]?.netInvested);

const START = entry("2025-07-01", { [A]: [1100, "100", "10"], [B]: [1300, "50", "24"] });
const months = (count: number, from = 1): MoneyEntry[] =>
  Array.from({ length: count }, (_, index) => {
    const serial = 6 + from + index;
    const day = `${String(2025 + Math.floor(serial / 12))}-${String((serial % 12) + 1).padStart(2, "0")}-01`;
    return entry(day, { [A]: [1100 + index, "100", "10"], [B]: [1300, "50", "24"] });
  });

describe("a history whose share counts never change", () => {
  it("fills in the start and needs one answer for all the rest", () => {
    const made = plan([START, ...months(16)]);
    expect(fund(made, START.id, A).answer.opening).toBe("1.000,00");
    expect(made).toMatchObject({ quiet: 16, missing: 1, stretches: [], needsNothingElse: true });
    const ready = plan([START, ...months(16)], { nothingElse: true });
    expect(ready.missing).toBe(0);
    expect(new Set(invested(recorded(ready), A))).toEqual(new Set([euros(1000)]));
    expect(new Set(invested(recorded(ready), B))).toEqual(new Set([euros(1200)]));
  });
  it("asks for the start of a fund without a cost, and never takes it as zero", () => {
    const made = plan([entry("2025-07-01", { [A]: [1100, "100"] })]);
    expect(made.missing).toBe(1);
    expect(made.statements[0]?.commands).toEqual([]);
  });
  it("goes back to a question when what was filled in is taken out", () => {
    const made = plan([START], { answers: { [fundKey(START.id, A)]: { opening: "" } } });
    expect(made.missing).toBe(1);
  });
});

describe("a share count that changes", () => {
  const more = entry("2025-08-01", { [A]: [1800, "150", "12"], [B]: [1300, "50", "24"] });
  const fewer = entry("2025-08-01", { [A]: [1100, "100", "10"], [B]: [780, "30", "24"] });

  it("offers what a purchase cost, and records what the person leaves or corrects", () => {
    const made = plan([START, more], { nothingElse: true });
    expect(fund(made, more.id, A)).toMatchObject({ place: "change", single: true });
    expect(made.missing).toBe(0);
    expect(invested(recorded(made), A)).toEqual([euros(1000), euros(1800)]);
    const fee = { [fundKey(more.id, A)]: { moneyIn: "814,00" } };
    expect(invested(recorded(plan([START, more], { nothingElse: true, answers: fee })), A)).toEqual([
      euros(1000),
      euros(1814),
    ]);
  });
  it("asks what was received for a sale, which the file does not say", () => {
    const made = plan([START, fewer], { nothingElse: true });
    expect(fund(made, fewer.id, B)).toMatchObject({ found: { move: { shares: "20", worth: euros(520) } } });
    expect(made.missing).toBe(1);
    const answers = { [fundKey(fewer.id, B)]: { moneyOut: "500" } };
    expect(invested(recorded(plan([START, fewer], { nothingElse: true, answers })), B)).toEqual([
      euros(1200),
      euros(700),
    ]);
  });
  it("counts a payout the person adds, although the shares are the same", () => {
    const key = fundKey(more.id, B);
    const asked = plan([START, more], { nothingElse: true, elsewhere: [key] });
    expect(fund(asked, more.id, B).place).toBe("elsewhere");
    expect(asked.missing).toBe(1);
    const said = plan([START, more], { nothingElse: true, elsewhere: [key], answers: { [key]: { moneyOut: "30" } } });
    expect(invested(recorded(said), B)).toEqual([euros(1200), euros(1170)]);
  });
  it("shows the amounts before a later fund only once the earlier ones are given", () => {
    const later = entry("2025-09-01", { [A]: [1900, "160", "12"], [B]: [780, "30", "24"] });
    expect(fund(plan([START, fewer, later]), later.id, B).before).toBeNull();
  });
});

describe("statements without share counts", () => {
  const bare = (day: string) => entry(day, { [A]: [1100], [B]: [1300] });
  const after = entry("2025-10-01", { [A]: [1100, "100", "10"], [B]: [1300, "50", "24"] });

  it("are asked about once, together", () => {
    const entries = [START, bare("2025-08-01"), bare("2025-09-01"), after];
    const made = plan(entries);
    expect(made.stretches).toEqual([
      { key: "2025-08-01", from: START.date, to: after.date, without: 2, answer: "", seen: [] },
    ]);
    expect(made.missing).toBe(1);
    const none = plan(entries, { moved: { "2025-08-01": "no" } });
    expect(none.missing).toBe(0);
    expect(invested(recorded(none), A)).toEqual(Array(4).fill(euros(1000)));
  });
  it("say when the shares before and after differ, and offer the difference where it shows", () => {
    const grown = entry("2025-09-01", { [A]: [1800, "150", "12"], [B]: [1300, "50", "24"] });
    const made = plan([START, bare("2025-08-01"), grown], { moved: { "2025-08-01": "yes" } });
    expect(made.stretches[0]?.seen).toMatchObject([{ move: { kind: "more", shares: "50" } }]);
    expect(fund(made, grown.id, A)).toMatchObject({ place: "stretch", answer: { moneyIn: "800,00" } });
    expect(fund(made, "2025-08-01", A).answer).toMatchObject({ moneyIn: "", moneyOut: "" });
    expect(made.missing).toBe(3);
  });
});

describe("after a saved history", () => {
  const first = applyImport(
    EMPTY_LEDGER,
    START.statement,
    START.date,
    [
      command(A, "Start", { openingNetInvested: euros(1014) }),
      command(B, "Start", { openingNetInvested: euros(1214) }),
    ],
    "saved",
    "valuation-date",
  );
  if (!first.ok) throw new Error("The synthetic start is refused.");
  const next = entry("2025-08-01", { [A]: [1800, "150", "12"], [B]: [1300, "50", "24"] });

  it("compares with the last saved statement and keeps what was said then", () => {
    const units = [{ date: START.date, ...START.statement.shares }];
    const made = plan([next], { nothingElse: true }, first.state, units);
    expect(made.missing).toBe(0);
    expect(invested(recorded(made, first.state), A)).toEqual([euros(1014), euros(1814)]);
  });
  it("asks when the last saved statement was typed without shares", () => {
    expect(plan([next], {}, first.state).stretches).toMatchObject([{ without: 0, from: START.date, to: next.date }]);
  });
});

describe("what else a statement asks", () => {
  it("offers what a new fund cost, and asks about one that is gone", () => {
    const next = entry("2025-08-01", { [A]: [1100, "100", "10"], [syntheticIsin("FUNDC")]: [500, "10", "49"] });
    const made = plan([START, next], { nothingElse: true });
    expect(fund(made, next.id, syntheticIsin("FUNDC")).answer.moneyIn).toBe("490,00");
    expect(fund(made, next.id, B).error).toContain("Confirm whether you sold all");
    const sold = { [fundKey(next.id, B)]: { sold: "yes", moneyOut: "1.250" } } as const;
    const last = entry("2025-09-01", { [A]: [1100, "100", "10"], [syntheticIsin("FUNDC")]: [500, "10", "49"] });
    const done = plan([START, next, last], { nothingElse: true, answers: sold });
    expect(done.missing).toBe(0);
    expect(recorded(done).snapshots.at(-1)?.holdings[B]).toMatchObject({ status: "closed", netInvested: euros(-50) });
  });
  it("asks once for money the reader has no rule for, whichever statements hold it", () => {
    const categories = [{ label: "Bonds", subtotal: euros(10), tracked: false, known: false }];
    const entries = ["2025-07-01", "2025-08-01"].map((day) => entry(day, { [A]: [1, "1", "1"] }, { categories }));
    const made = plan(entries, { nothingElse: true });
    expect(made.unknown.map((item) => item.label)).toEqual(["Bonds, 1 July 2025", "Bonds, 1 August 2025"]);
    expect(made.missing).toBe(1);
  });
});

it("plans 180 statements fast enough to follow typing", () => {
  const entries = [START, ...months(179)];
  const started = performance.now();
  plan(entries);
  expect(performance.now() - started).toBeLessThan(250);
});
