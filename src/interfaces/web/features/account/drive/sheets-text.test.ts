import { describe, expect, it } from "vitest";
import type { OtherSheet, SheetContents } from "../../../../../applications/session/sheets-model";
import { date } from "../../../../../../tests/fixtures/session/session-test-support";
import {
  describeContents,
  describeOnlyHere,
  describeSheets,
  describeUseSheet,
  nameSheet,
  sheetsTitle,
} from "./sheets-text";

const holding = (...days: string[]): SheetContents => ({ statements: days.map(date), expenseDays: 0 });
const other = (holds: SheetContents | null): OtherSheet => ({
  workbook: { id: "other", url: "https://example.test/other" },
  made: new Date(2026, 11, 3).getTime(),
  holds,
});

describe("what is said of another sheet", () => {
  it("says nothing when there is one sheet, or nobody looked", () => {
    expect(sheetsTitle(undefined)).toBeNull();
    expect(sheetsTitle({ inTrash: false, others: [] })).toBeNull();
  });

  it("names the trash first, because Google deletes what is in it", () => {
    expect(sheetsTitle({ inTrash: true, others: [other(null)] })).toBe("Your sheet is in the trash");
    expect(describeSheets({ inTrash: true, others: [] })).toHaveLength(1);
    expect(describeSheets({ inTrash: true, others: [other(null)] })[0]).toContain("30 days");
    expect(sheetsTitle({ inTrash: false, others: [other(null)] })).toBe("You have two FolioDash sheets");
    expect(sheetsTitle({ inTrash: false, others: [other(null), other(null)] })).toBe("You have 3 FolioDash sheets");
  });

  it("says what each one holds, day first", () => {
    expect(nameSheet(other(null))).toBe("The sheet made on 3 December 2026");
    expect(nameSheet({ ...other(null), made: null })).toBe("The sheet you used before");
    expect(describeContents({ ...holding("2026-01-31", "2026-02-28"), expenseDays: 1 })).toBe(
      "2 statements, the last from 28 February 2026. 1 day of work expenses.",
    );
    expect(describeContents(holding())).toBe("No statements. No work expenses.");
    expect(describeContents(null)).toContain("cannot be used here");
  });

  it("names the statements only one of them has, and counts them when there are many", () => {
    const short = holding("2026-01-31");
    expect(describeOnlyHere(holding("2026-01-31", "2026-02-28"), [short, null])).toBe(
      "Only in this sheet: 28 February 2026.",
    );
    expect(describeOnlyHere(short, [holding("2026-01-31", "2026-02-28")])).toBeNull();
    expect(describeOnlyHere(null, [short])).toBeNull();
    expect(describeOnlyHere(holding("2026-02-01", "2026-03-01", "2026-04-01", "2026-05-01"), [short])).toBe(
      "4 statements are only in this sheet.",
    );
  });

  it("never calls a refused change a success", () => {
    expect(describeUseSheet({ status: "using", statements: 2 })).toMatchObject({ good: true });
    for (const outcome of [
      { status: "unresolved-save" },
      { status: "superseded" },
      { status: "sign-in-failed", reason: "closed" },
      { status: "failed", failure: "unreadable" },
      { status: "failed", failure: "network" },
    ] as const)
      expect(describeUseSheet(outcome).good).toBe(false);
  });
});
