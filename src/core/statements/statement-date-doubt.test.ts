import { describe, expect, it } from "vitest";
import { date } from "../../../tests/fixtures/ledger-builders";
import type { DateSource } from "./statement-date";
import { dateDoubt, dateDoubtText, dateInName } from "./statement-date-doubt";

const doubt = (day: string, name: string, source: DateSource = "file-created") =>
  dateDoubt({ date: date(day), source }, [name]);

describe("a date in a name", () => {
  it.each([
    ["Bank 2026-03-31", "2026-03-31"],
    ["31-03-2026", "2026-03-31"],
    ["31.03.2026", "2026-03-31"],
    ["2026-02-30", null],
    ["March 2026", null],
    ["2026-03", null],
    ["2026-03-31 to 2026-04-30", null],
    ["2026-03-31 and 31-03-2026", null],
  ])("proposes a date only for one unambiguous full date in %s", (name, expected) => {
    expect(dateInName(name)).toBe(expected);
  });
});

describe("a proposed date that needs the person's word", () => {
  it.each([
    ["2026-12-27", "holdings 2026-03-31.xlsx", "other-day", "2026-03-31"],
    ["2026-12-27", "31-03-2026.xlsx", "other-day", "2026-03-31"],
    ["2026-12-27", "march, saved again.xlsx", "other-month", "2026-03-31"],
    ["2026-12-27", "Febbraio.xlsx", "other-month", "2026-02-28"],
    ["2026-01-05", "december.xlsx", "other-month", "2025-12-31"],
    ["2026-03-31", "march 2025.xlsx", "other-month", "2025-03-31"],
    ["2026-12-27", "holdings_2026-03.xlsx", "other-month", "2026-03-31"],
  ])("%s for %s", (day, name, reason, suggested) => {
    expect(doubt(day, name)).toEqual({ reason, suggested });
  });

  it.each([
    ["2026-03-31", "march.xlsx"],
    ["2026-03-12", "holdings 2026-03.xlsx"],
    ["2026-03-31", "2026-03-31.xlsx"],
    ["2026-03-31", "january to march.xlsx"],
    ["2026-03-31", "export.xlsx"],
    ["2026-03-31", "Marchesi.xlsx"],
  ])("takes %s for %s without asking", (day, name) => {
    expect(doubt(day, name)).toBeNull();
  });

  it("asks when only the day it was last saved is known, unless its name agrees on the day", () => {
    expect(doubt("2026-12-27", "export.xlsx", "file-modified")?.reason).toBe("last-saved");
    expect(doubt("2026-12-27", "2026-12-27.xlsx", "file-modified")).toBeNull();
  });

  it("says what disagrees", () => {
    const day = date("2026-12-27");
    expect(dateDoubtText({ reason: "other-month", suggested: date("2026-03-31") }, day)).toBe(
      "Its name points to March 2026, but the file was made on 27 December 2026.",
    );
    expect(dateDoubtText({ reason: "other-day", suggested: date("2026-03-31") }, day)).toContain("31 March 2026");
    expect(dateDoubtText({ reason: "last-saved", suggested: day }, day)).toContain("last saved on 27 December 2026");
  });
});
