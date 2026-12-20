import { describe, expect, it } from "vitest";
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
});
