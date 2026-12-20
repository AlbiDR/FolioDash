import { describe, expect, it } from "vitest";
import { buildManualSheet } from "../../../../adapters/fideuram/fideuram-manual-sheet";
import { manualSource } from "../../features/import/manual/manual-statement";
import { formatEuro } from "../../../../core/values/money";
import type { IsoDate } from "../../../../core/values/iso-date";
import { syntheticSheet } from "../../../../../tests/fixtures/synthetic-fideuram-sheet";
import { twoSavedMonths } from "../../../../../tests/fixtures/saved-months";
import { statementUnits } from "../../../../applications/import/rebuild";
import { interpretStatement } from "./interpret-statement";

describe("units read from the saved bank statements (FD-034)", () => {
  it("reads each statement's units, exactly, with today's reader", () => {
    const { sources } = twoSavedMonths();
    const units = statementUnits(sources, interpretStatement);
    expect(units.map((entry) => entry.date)).toEqual(["2026-01-31", "2026-02-28"]);
    // The synthetic statement lists 100 units of the euro fund and 50 of the dollar fund (tests/fixtures).
    expect(units[0]?.units).toEqual({
      US0378331005: "100",
      AU0000XVGZA3: "50",
    });
    // Only February's price moved; the units are what the bank lists, unchanged.
    expect(units[1]?.units).toEqual(units[0]?.units);
  });

  it("has none for a history saved before statements were kept, or a statement that cannot be read", () => {
    expect(statementUnits(twoSavedMonths(false).sources, interpretStatement)).toEqual([]);
    const { sources } = twoSavedMonths();
    const unreadable = sources.map((source) => ({
      ...source,
      sheet: { rows: "not a sheet" } as never,
    }));
    expect(statementUnits(unreadable, interpretStatement)).toEqual([]);
    expect(statementUnits(sources, () => ({ ok: false, message: "no" }))).toEqual([]);
  });

  it("gives a statement typed by hand the same funds, total and units as the Excel it was copied from", () => {
    const excel = interpretStatement(syntheticSheet());
    expect(excel.ok).toBe(true);
    if (!excel.ok) return;
    const italian = (plain: string): string => plain.replace(".", ",");
    const typed = excel.statement.funds.map((fund) => ({
      name: fund.name,
      isin: fund.isin,
      amount: formatEuro(fund.marketValue).replace("€", ""),
      ...(excel.units?.[fund.isin] === undefined ? {} : { shares: italian(excel.units[fund.isin] ?? "") }),
    }));
    const source = manualSource(typed, "2026-02-28" as IsoDate, buildManualSheet);
    expect(source).not.toBeNull();
    if (source === null) return;
    const byHand = interpretStatement(source.sheet);
    expect(byHand.ok).toBe(true);
    if (!byHand.ok) return;
    expect(byHand.statement).toEqual(excel.statement);
    expect(byHand.units).toEqual(excel.units);
  });
});
