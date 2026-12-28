import { describe, expect, it } from "vitest";
import { syntheticIsin } from "../../../tests/fixtures/ledger-builders";
import { EMPTY_LEDGER, type LedgerState, type Snapshot } from "../portfolio/ledger";
import { toEuroCents } from "../values/money";
import { parseIsoDate } from "../values/iso-date";
import { type FundCommand, type StatementInput, applyImport } from "./import-plan";
import { insertStatement, insertionSteps, savedStatement } from "./insertion";
import { changeStatement, decisionsFor } from "./statement-change";

const FIRST = syntheticIsin("ONE");
const SECOND = syntheticIsin("TWO");
const cents = (value: number) => toEuroCents(value) ?? 0;
const day = (text: string) => parseIsoDate(text) ?? expect.fail(text);

type Move = readonly [action: FundCommand["action"], value: number, moneyIn?: number, moneyOut?: number];

/** A history written as one line per statement: what each fund is worth and what moved in it. */
function history(statements: readonly (readonly [date: string, funds: Readonly<Record<string, Move>>])[]): LedgerState {
  let state = EMPTY_LEDGER;
  for (const [date, funds] of statements) {
    const listed = Object.entries(funds).filter(([, [action]]) => action !== "Close" && action !== "Closed");
    const statement = {
      funds: listed.map(([isin, [, value]]) => ({ isin, name: `Fund ${isin}`, marketValue: cents(value) })),
      fundsSubtotal: cents(listed.reduce((sum, [, [, value]]) => sum + value, 0)),
    } as StatementInput;
    const commands = Object.entries(funds).map(([isin, [action, , moneyIn = 0, moneyOut = 0]]) => ({
      isin,
      action,
      comment: "",
      moneyIn: cents(action === "Start" ? 0 : moneyIn),
      moneyOut: cents(moneyOut),
      ...(action === "Start" ? { openingNetInvested: cents(moneyIn) } : {}),
    })) as FundCommand[];
    const applied = applyImport(state, statement, day(date), commands, "full", "valuation-date");
    if (!applied.ok) throw new Error(JSON.stringify(applied.issues));
    state = applied.state;
  }
  return state;
}

function without(full: LedgerState, ...dates: readonly string[]): LedgerState {
  let state = full;
  for (const date of dates.toReversed()) {
    const changed = changeStatement(state, day(date), null, "full");
    if (!changed.ok) throw new Error(changed.message);
    state = changed.state;
  }
  return state;
}

/** Puts the statements of `dates` back one save at a time, and gives every history on the way. */
function putBack(saved: LedgerState, full: LedgerState, dates: readonly string[]): readonly LedgerState[] {
  const taken = (date: string): Snapshot => full.snapshots.find((item) => item.date === date) ?? expect.fail(date);
  const after = full.snapshots.find((item) => item.date > (dates.at(-1) ?? "")) ?? expect.fail("nothing after");
  const steps = insertionSteps(
    saved,
    dates.map((date) => ({
      date: day(date),
      statement: savedStatement(full.funds, taken(date)),
      commands: decisionsFor(taken(date), []),
    })),
    decisionsFor(after, []).map(({ isin, action, comment, moneyIn, moneyOut }) => ({
      isin,
      action,
      comment,
      moneyIn,
      moneyOut,
    })),
  );
  let state = saved;
  return steps.map((step) => {
    const result = insertStatement(state, step, "full");
    if (!result.ok) throw new Error(result.messages.join(" "));
    state = result.state;
    return state;
  });
}

const FULL = history([
  ["2026-01-31", { [FIRST]: ["Start", 1000, 900] }],
  ["2026-02-28", { [FIRST]: ["Keep", 1300, 200], [SECOND]: ["Add", 500, 480] }],
  ["2026-03-31", { [FIRST]: ["Keep", 1250, 0, 100], [SECOND]: ["Keep", 510] }],
  ["2026-04-30", { [FIRST]: ["Keep", 1260], [SECOND]: ["Close", 0, 0, 520] }],
  ["2026-05-31", { [FIRST]: ["Keep", 1270, 10], [SECOND]: ["Closed", 0] }],
]);

const GAP = history([
  ["2026-01-31", { [FIRST]: ["Start", 1000, 900] }],
  ["2026-04-30", { [FIRST]: ["Keep", 1260, 200, 100] }],
  ["2026-05-31", { [FIRST]: ["Keep", 1270, 10] }],
]);

describe("adding a statement before one that is saved", () => {
  it("gives the history that would be there had it been added in its turn", () => {
    for (const date of ["2026-02-28", "2026-03-31"])
      expect(putBack(without(FULL, date), FULL, [date]).at(-1)).toEqual(FULL);
    // The second fund was bought and sold in the months that were missing, so the saved history never knew it.
    expect(putBack(GAP, FULL, ["2026-02-28", "2026-03-31"]).at(-1)).toEqual(FULL);
  });

  it("puts months before the first saved one, whose opening becomes a movement", () => {
    const dates = ["2026-01-31", "2026-02-28"];
    const saved = without(FULL, ...dates);
    expect(saved.snapshots[0]?.holdings[FIRST]?.action).toBe("Start");
    expect(putBack(saved, FULL, dates).at(-1)).toEqual(FULL);
  });

  it("leaves a history that counts all the money after each save, also when it stops half way", () => {
    const dates = ["2026-02-28", "2026-03-31"];
    for (const step of putBack(GAP, FULL, dates)) {
      expect(step.snapshots.at(-1)?.holdings[FIRST]?.netInvested).toBe(1010);
      expect(step.snapshots.at(-1)?.holdings[SECOND]?.netInvested).toBe(-40);
    }
  });

  it("takes a fund bought and sold before the first saved statement, which that one never listed", () => {
    const saved = history([
      ["2026-03-31", { [FIRST]: ["Start", 1000, 900] }],
      ["2026-05-31", { [FIRST]: ["Keep", 1100], [SECOND]: ["Add", 300, 300] }],
    ]);
    const full = history([
      ["2026-01-31", { [FIRST]: ["Start", 800, 900] }],
      ["2026-02-15", { [FIRST]: ["Keep", 800], [SECOND]: ["Add", 50, 50] }],
      ["2026-02-28", { [FIRST]: ["Keep", 900], [SECOND]: ["Close", 0, 0, 60] }],
      ["2026-03-31", { [FIRST]: ["Keep", 1000], [SECOND]: ["Closed", 0] }],
      ["2026-05-31", { [FIRST]: ["Keep", 1100], [SECOND]: ["Reopen", 300, 300] }],
    ]);
    const steps = putBack(saved, full, ["2026-01-31", "2026-02-15", "2026-02-28"]);
    expect(steps).toHaveLength(3);
    expect(steps.at(-1)?.snapshots).toEqual(full.snapshots);
  });

  it("never changes a saved value or status, and refuses answers that would", () => {
    const saved = without(FULL, "2026-03-31");
    const march = FULL.snapshots[2] ?? expect.fail("march");
    const sold = {
      date: march.date,
      statement: savedStatement(FULL.funds.slice(0, 1), { ...march, fundsSubtotal: cents(1250) as never }),
      commands: decisionsFor(march, []).map((command) =>
        command.isin === SECOND ? { ...command, action: "Close" as const } : command,
      ),
    };
    const april = decisionsFor(FULL.snapshots[3] ?? expect.fail("april"), []);
    expect(insertStatement(saved, { ...sold, next: april }, "next").ok).toBe(false);
  });

  it("refuses a day that is saved already and one after every saved statement", () => {
    const [first] = FULL.snapshots;
    if (first === undefined) return expect.fail("fixture");
    const item = { statement: savedStatement(FULL.funds, first), commands: [], next: [] };
    expect(insertStatement(FULL, { ...item, date: first.date }, "next")).toEqual({
      ok: false,
      messages: ["A statement of this day is already saved."],
    });
    expect(insertStatement(FULL, { ...item, date: day("2026-06-30") }, "next").ok).toBe(false);
  });

  it("keeps every saved statement but the next one as it was, and the history it was given", () => {
    const saved = without(FULL, "2026-02-28");
    const before = JSON.stringify(saved);
    const after = putBack(saved, FULL, ["2026-02-28"]).at(-1);
    expect(after?.snapshots.slice(3)).toEqual(saved.snapshots.slice(2));
    expect(after?.snapshots.map(({ fundsSubtotal }) => fundsSubtotal)).toEqual(
      FULL.snapshots.map(({ fundsSubtotal }) => fundsSubtotal),
    );
    expect(JSON.stringify(saved)).toBe(before);
  });

  it("keeps the names the funds already have", () => {
    const february = FULL.snapshots[1] ?? expect.fail("february");
    const march = FULL.snapshots[2] ?? expect.fail("march");
    const saved = without(FULL, "2026-02-28");
    const statement = savedStatement(FULL.funds, february);
    const renamed = { ...statement, funds: statement.funds.map((fund) => ({ ...fund, name: `Old ${fund.name}` })) };
    const insertion = { date: february.date, statement: renamed, commands: decisionsFor(february, []) };
    const result = insertStatement(saved, { ...insertion, next: decisionsFor(march, []) }, "next");
    if (!result.ok) return expect.fail(result.messages.join(" "));
    expect(result.state.funds.map(({ fullName }) => fullName)).toEqual(saved.funds.map(({ fullName }) => fullName));
  });

  it("calls a later purchase a reopening when the fund was already sold before, also at a value of zero", () => {
    for (const value of [300, 0]) {
      const saved = history([
        ["2026-02-28", { [FIRST]: ["Start", 1000, 900] }],
        ["2026-03-31", { [FIRST]: ["Keep", 1100], [SECOND]: ["Add", value, value] }],
      ]);
      const full = history([
        ["2026-01-31", { [FIRST]: ["Start", 900, 900], [SECOND]: ["Start", 100, 100] }],
        ["2026-02-28", { [FIRST]: ["Keep", 1000], [SECOND]: ["Close", 0, 0, 100] }],
        ["2026-03-31", { [FIRST]: ["Keep", 1100], [SECOND]: ["Reopen", value, value] }],
      ]);
      const after = putBack(saved, full, ["2026-01-31"]).at(-1);
      expect(after?.snapshots).toEqual(full.snapshots);
      expect(after?.snapshots[2]?.holdings[SECOND]).toMatchObject({ action: "Reopen", status: "active" });
    }
  });

  it("refuses an insertion without the decisions of the statement after it", () => {
    const march = FULL.snapshots[2] ?? expect.fail("march");
    const saved = without(FULL, "2026-03-31");
    const statement = savedStatement(FULL.funds, march);
    const insertion = { date: march.date, statement, commands: decisionsFor(march, []), next: [] };
    expect(insertStatement(saved, insertion, "next").ok).toBe(false);
  });

  it("refuses amounts whose totals are too large to hold", () => {
    const saved = history([["2026-02-28", { [FIRST]: ["Start", 1000, 900], [SECOND]: ["Start", 500, 480] }]]);
    const listed = savedStatement(saved.funds, saved.snapshots[0] ?? expect.fail("february"));
    const most = Number.MAX_SAFE_INTEGER;
    const command = (isin: string) => ({ isin, comment: "", moneyIn: cents(0), moneyOut: cents(0) });
    const commands = [FIRST, SECOND].map((isin) => ({
      ...command(isin),
      action: "Start",
      openingNetInvested: cents(most),
    })) as FundCommand[];
    const next = [FIRST, SECOND].map((isin) => ({ ...command(isin), action: "Keep" })) as FundCommand[];
    const result = insertStatement(saved, { date: day("2026-01-31"), statement: listed, commands, next }, "next");
    expect(result).toEqual({
      ok: false,
      messages: ["The totals are larger than FolioDash can hold. Check the amounts you entered."],
    });
  });
});
