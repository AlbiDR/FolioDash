import { describe, expect, it } from "vitest";
import { command, date, euros, syntheticIsin } from "../../../tests/fixtures/ledger-builders";
import { EMPTY_LEDGER } from "../../core/portfolio/ledger";
import { applyImport } from "../../core/statements/import-plan";
import type { ExcelHistoryEntry } from "./excel-history";
import { fundsBeside, stillToAdd, typedId } from "./typed-month";

const ISIN = syntheticIsin("SAVED");
const OTHER = typedId({ name: "Bond Fund", isin: "" }) ?? expect.fail("no id");

function entry(day: string, funds: Readonly<Record<string, number>>, more: Partial<ExcelHistoryEntry> = {}) {
  const listed = Object.entries(funds).map(([isin, euro]) => ({
    isin,
    name: `Fund ${isin}`,
    marketValue: euros(euro),
  }));
  const total = euros(Object.values(funds).reduce((sum, euro) => sum + euro, 0));
  const outcome = { ok: true, statement: { funds: listed, fundsSubtotal: total } };
  return {
    id: day,
    fileName: `${day}.xlsx`,
    date: day,
    selected: true,
    sheet: { outcome },
    ...more,
  } as ExcelHistoryEntry;
}

const applied = applyImport(
  EMPTY_LEDGER,
  { funds: [{ isin: ISIN, name: "Saved Fund", marketValue: euros(1000) }], fundsSubtotal: euros(1000) },
  date("2026-03-31"),
  [command(ISIN, "Start", { openingNetInvested: euros(900) })],
  "first",
  "valuation-date",
);
const SAVED = applied.ok ? applied.state : expect.fail("The saved statement was refused.");

describe("the funds a typed month is asked for", () => {
  const january = entry("2026-01-31", { [OTHER]: 500 });
  it("takes those of the statement before it, then what only the one after it holds", () => {
    expect(fundsBeside(SAVED, [january], date("2026-02-28"))).toEqual([
      { id: OTHER, name: `Fund ${OTHER}`, value: euros(500), on: "2026-01-31" },
      { id: ISIN, name: "Saved Fund", value: euros(1000), on: "2026-03-31" },
    ]);
    const both = entry("2026-01-31", { [ISIN]: 800 });
    expect(fundsBeside(SAVED, [both], date("2026-02-28")).map(({ value }) => value)).toEqual([euros(800)]);
  });
  it("takes those of the latest statement while there is no day, and none where there is no statement", () => {
    expect(fundsBeside(SAVED, [january], null).map(({ id }) => id)).toEqual([ISIN]);
    expect(fundsBeside(EMPTY_LEDGER, [], null)).toEqual([]);
  });
  it("does not ask for the funds of a statement that is left out, unreadable, or whose day is not sure", () => {
    const unusable = [
      entry("2026-01-31", { [OTHER]: 1 }, { selected: false }),
      entry("", { [OTHER]: 2 }),
      entry("2026-01-30", { [OTHER]: 3 }, { doubt: {} as NonNullable<ExcelHistoryEntry["doubt"]> }),
      { ...january, sheet: { outcome: { ok: false, issues: [] } } } as unknown as ExcelHistoryEntry,
    ];
    expect(fundsBeside(EMPTY_LEDGER, unusable, date("2026-02-28"))).toEqual([]);
  });
});

it("knows a typed fund by its ISIN, by its name without one, and not at all when the ISIN is wrong", () => {
  expect(typedId({ name: "Any name", isin: ISIN })).toBe(ISIN);
  expect(typedId({ name: " Bond Fund ", isin: "" })).toBe(OTHER);
  expect(typedId({ name: "Bond Fund", isin: "NOT AN ISIN" })).toBeNull();
});

it("no longer offers a statement that was saved meanwhile, and keeps another one of the same day", () => {
  const same = entry("2026-03-31", { [ISIN]: 1000 });
  const corrected = entry("2026-03-31", { [ISIN]: 1001 });
  const other = entry("2026-04-30", { [ISIN]: 1000 });
  expect(stillToAdd([same, corrected, other], SAVED)).toEqual([corrected, other]);
});
