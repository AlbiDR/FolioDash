import { describe, expect, it } from "vitest";
import { command, date, euros, syntheticIsin } from "../../../tests/fixtures/ledger-builders";
import { EMPTY_LEDGER, type LedgerState } from "../../core/portfolio/ledger";
import { type FundCommand, type StatementInput, applyImport } from "../../core/statements/import-plan";
import type { HistoryStatement } from "./history-import";
import { planHistorySteps } from "./history-steps";

const ISIN = syntheticIsin("SAVED");

/** What moved in the one fund: what was put in by the first statement, or what came in and out since the one before. */
const start = (putIn: number): FundCommand => command(ISIN, "Start", { openingNetInvested: euros(putIn) });
const keep = (moneyIn = 0, moneyOut = 0): FundCommand =>
  command(ISIN, "Keep", { moneyIn: euros(moneyIn), moneyOut: euros(moneyOut) });
const worth = (euro: number): StatementInput => ({
  funds: [{ isin: ISIN, name: "Synthetic Fund", marketValue: euros(euro) }],
  fundsSubtotal: euros(euro),
});
const added = (day: string, euro: number, command: FundCommand) => ({
  saved: false as const,
  date: date(day),
  statement: worth(euro),
  commands: [command],
  commandId: `save-${day}`,
});
const alreadySaved = (command: FundCommand) => ({ saved: true as const, commands: [command] });

function historyOf(...statements: readonly HistoryStatement[]): LedgerState {
  return statements.reduce<LedgerState>((state, item) => {
    const applied = applyImport(state, item.statement, item.date, item.commands, item.commandId, "valuation-date");
    return applied.ok ? applied.state : expect.fail(JSON.stringify(applied.issues));
  }, EMPTY_LEDGER);
}

// 900 put in by February, then 50 more in March: 950 altogether.
const SAVED = historyOf(added("2026-02-28", 1000, start(900)), added("2026-03-31", 1100, keep(50)));

describe("the saves of an import", () => {
  it("puts an older statement in its place first, then the newer one, and leaves what was put in as it was", () => {
    const source = { name: "Sheet", raw: [] } as unknown as NonNullable<HistoryStatement["source"]>;
    const planned = planHistorySteps(
      SAVED,
      [
        { ...added("2026-01-31", 800, start(700)), source },
        alreadySaved(keep(200)),
        added("2026-04-30", 1200, keep(30)),
      ],
      "valuation-date",
    );
    if (!planned.ok) expect.fail(planned.messages.join(" "));
    expect(planned.steps.map(({ date: day, commandId, next }) => [day, commandId, next?.length])).toEqual([
      ["2026-01-31", "save-2026-01-31", 1],
      ["2026-04-30", "save-2026-04-30", undefined],
    ]);
    expect(planned.steps[0]).toMatchObject({ source, next: [{ action: "Keep", moneyIn: euros(200) }] });
    expect(planned.steps[1]).not.toHaveProperty("source");
    expect(planned.changes).toEqual([]);
  });

  it("names the fund and both amounts when the money put in by the latest saved statement becomes another", () => {
    const planned = planHistorySteps(
      SAVED,
      [added("2026-01-31", 800, start(700)), alreadySaved(keep(100))],
      "valuation-date",
    );
    expect(planned).toMatchObject({
      ok: true,
      changes: [{ isin: ISIN, name: "Synthetic Fund", from: euros(950), to: euros(850) }],
    });
  });

  it("starts an empty history without comparing it with anything", () => {
    const planned = planHistorySteps(EMPTY_LEDGER, [added("2026-01-31", 800, start(700))], "monthly");
    expect(planned).toMatchObject({ ok: true, changes: [] });
  });

  it("says the day and the reason when the spreadsheet would refuse an older or a newer statement", () => {
    const older = planHistorySteps(
      SAVED,
      [added("2026-02-28", 800, start(700)), alreadySaved(keep(200))],
      "valuation-date",
    );
    const newer = planHistorySteps(SAVED, [added("2026-03-31", 1200, keep())], "valuation-date");
    for (const [planned, day] of [
      [older, "28 February 2026: "],
      [newer, "31 March 2026: "],
    ] as const) {
      if (planned.ok) expect.fail("It was accepted.");
      expect(planned.messages.length).toBeGreaterThan(0);
      expect(planned.messages.every((message) => message.startsWith(day) && message.length > day.length)).toBe(true);
    }
  });
});
