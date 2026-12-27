import { describe, expect, it } from "vitest";
import { command, date, euros, fundStatement, syntheticIsin } from "../../../tests/fixtures/ledger-builders";
import { EMPTY_LEDGER, type LedgerState } from "../../core/portfolio/ledger";
import { type FundCommand, applyImport } from "../../core/statements/import-plan";
import { previousReadableViews, readableView } from "./readable-view";

const HELD = syntheticIsin("HELD");
const SOLD = syntheticIsin("SOLD");

/** 1,000 in a fund still held, and 3,000 in one sold for 2,400. */
function oneSold(): LedgerState {
  const step = (state: LedgerState, on: string, funds: [string, number][], commands: FundCommand[]): LedgerState => {
    const result = applyImport(state, fundStatement(funds), date(on), commands, on);
    if (!result.ok) throw new Error(JSON.stringify(result.issues));
    return result.state;
  };
  const start = step(
    EMPTY_LEDGER,
    "2026-01-15",
    [
      [HELD, 1000],
      [SOLD, 3000],
    ],
    [
      command(HELD, "Start", { openingNetInvested: euros(1000) }),
      command(SOLD, "Start", { openingNetInvested: euros(3000) }),
    ],
  );
  return step(
    start,
    "2026-02-14",
    [[HELD, 1100]],
    [command(HELD, "Keep"), command(SOLD, "Close", { moneyOut: euros(2400) })],
  );
}
const rowOf = (view: ReturnType<typeof readableView>, status: string) =>
  view.cells.find((row) => row.some((cell) => cell.value === status))?.map((cell) => cell.value);

describe("readableView", () => {
  it("says there is nothing yet for an empty ledger, and always says it is rebuilt and not a record", () => {
    const text = readableView(EMPTY_LEDGER)
      .cells.flat()
      .map((cell) => String(cell.value))
      .join(" ");
    expect(text).toContain("No statements recorded yet");
    expect(text).toContain("rebuilt");
  });

  it("titles the sheet simply FolioDash", () => {
    expect(readableView(EMPTY_LEDGER).cells[1]?.[1]?.value).toBe("FolioDash");
  });

  it("names the total of all funds Portfolio value", () => {
    const text = readableView(EMPTY_LEDGER)
      .cells.flat()
      .map((cell) => String(cell.value));
    expect(text.join(" ")).not.toContain("Fund value");
  });

  it("gives a sold fund's gain over all the money paid in, as the app does, and a held one's over its net invested", () => {
    const view = readableView(oneSold());
    expect(rowOf(view, "Closed")?.slice(4, 8)).toEqual([0, 3000, -600, -0.2]);
    expect(rowOf(view, "Active")?.slice(4, 8)).toEqual([1100, 1000, 100, 0.1]);
    expect(view.cells.flat().map((cell) => cell.value)).toContain("Net invested (if closed: total invested)");
  });

  it("still knows the tab as earlier builds wrote it, with what the sale left", () => {
    const newest = previousReadableViews(oneSold()).filter((view) => rowOf(view, "Closed") !== undefined);
    expect(newest.length).toBeGreaterThan(0);
    for (const view of newest) expect(rowOf(view, "Closed")?.slice(4, 8)).toEqual([0, 600, -600, -1]);
  });
});
