import { describe, expect, it } from "vitest";
import {
  type IsoDate,
  fromSpreadsheetSerial,
  monthSerial,
  parseIsoDate,
  toSpreadsheetSerial,
} from "../values/iso-date";
import { reportingMonths, statementLabels } from "./statement-labels";

function date(text: string): IsoDate {
  const result = parseIsoDate(text);
  if (result === null) throw new Error("bad date");
  return result;
}

function names(...texts: string[]): { short: string; long: string; kind: string }[] {
  return statementLabels(texts.map(date)).map(({ short, long, kind }) => ({ short, long, kind }));
}

describe("statementLabels", () => {
  it("names an export taken on the 1st to 3rd after the month it closes", () => {
    expect(names("2026-11-01")).toEqual([
      { short: "Oct 26", long: "October 2026 close, exported 1 November 2026", kind: "closes-previous-month" },
    ]);
    expect(names("2026-11-03")[0]).toMatchObject({
      short: "Oct 26",
      long: "October 2026 close, exported 3 November 2026",
    });
  });

  it("names an export from the first seven days after the month it closes", () => {
    expect(names("2026-11-07")[0]).toMatchObject({
      short: "Oct 26",
      long: "October 2026 close, exported 7 November 2026",
      kind: "closes-previous-month",
    });
    expect(names("2026-11-08")).toEqual([{ short: "Nov 26", long: "8 November 2026", kind: "unchanged" }]);
  });

  it("names a slightly early export in the last seven days as that month's close", () => {
    expect(names("2026-10-25")[0]).toMatchObject({
      short: "Oct 26",
      long: "October 2026 close, exported 25 October 2026",
      kind: "closes-month",
    });
    expect(names("2026-10-31")[0]).toMatchObject({ short: "Oct 26", kind: "closes-month" });
    expect(names("2026-10-24")).toEqual([{ short: "Oct 26", long: "24 October 2026", kind: "unchanged" }]);
  });

  it("measures the last seven days from the real month end, leap years included", () => {
    expect(names("2026-02-22")[0]).toMatchObject({ short: "Feb 26", kind: "closes-month" });
    expect(names("2026-02-21")[0]).toMatchObject({ kind: "unchanged" });
    expect(names("2028-02-23")[0]).toMatchObject({ short: "Feb 28", kind: "closes-month" });
    expect(names("2028-02-22")[0]).toMatchObject({ kind: "unchanged" });
    expect(names("2026-04-24")[0]).toMatchObject({ kind: "closes-month" });
    expect(names("2026-04-23")[0]).toMatchObject({ kind: "unchanged" });
  });

  it("leaves a date well inside a month named exactly as before", () => {
    expect(names("2026-11-14")).toEqual([{ short: "Nov 26", long: "14 November 2026", kind: "unchanged" }]);
    expect(names("2026-02-15")[0]).toMatchObject({ short: "Feb 26", kind: "unchanged" });
  });

  it("gives a second export around the same month end a date-only name", () => {
    expect(names("2026-10-28", "2026-11-03")).toEqual([
      { short: "Oct 26", long: "October 2026 close, exported 28 October 2026", kind: "closes-month" },
      { short: "3 Nov 26", long: "Statement of 3 November 2026", kind: "date-only" },
    ]);
  });

  it("lets a run of month-end exports, early and late, each close their own month", () => {
    const result = names("2026-09-29", "2026-11-01", "2026-11-30", "2027-01-02");
    expect(result.map((entry) => entry.short)).toEqual(["Sep 26", "Oct 26", "Nov 26", "Dec 26"]);
    expect(result.map((entry) => entry.kind)).toEqual([
      "closes-month",
      "closes-previous-month",
      "closes-month",
      "closes-previous-month",
    ]);
  });

  it("crosses year ends and leap years", () => {
    expect(names("2026-01-01")[0]).toMatchObject({
      short: "Dec 25",
      long: "December 2025 close, exported 1 January 2026",
    });
    expect(names("2026-03-01")[0]).toMatchObject({ short: "Feb 26" });
    expect(names("2028-03-01")[0]).toMatchObject({
      short: "Feb 28",
      long: "February 2028 close, exported 1 March 2028",
    });
  });

  it("makes an early export the close of a month that only had a mid-month statement", () => {
    expect(names("2026-01-15", "2026-02-01")).toEqual([
      { short: "15 Jan 26", long: "Statement of 15 January 2026", kind: "date-only" },
      { short: "Jan 26", long: "January 2026 close, exported 1 February 2026", kind: "closes-previous-month" },
    ]);
  });

  it("does not let one clash push later exports back to the old naming", () => {
    const result = names("2026-01-15", "2026-02-01", "2026-03-01", "2026-04-01");
    expect(result.map((entry) => entry.short)).toEqual(["15 Jan 26", "Jan 26", "Feb 26", "Mar 26"]);
    expect(result[2]).toMatchObject({
      long: "February 2026 close, exported 1 March 2026",
      kind: "closes-previous-month",
    });
  });

  it("names a series of 1st-of-month exports one month earlier throughout", () => {
    expect(names("2025-07-01", "2025-08-01", "2025-09-01").map((entry) => entry.short)).toEqual([
      "Jun 25",
      "Jul 25",
      "Aug 25",
    ]);
  });

  it("names a late export as the previous month's close when nothing else claims it", () => {
    const result = names(
      "2025-09-01",
      "2025-10-10",
      "2025-11-02",
      "2026-05-03",
      "2026-06-08",
      "2026-07-02",
      "2026-08-14",
      "2026-09-01",
    ).map((entry) => entry.short);
    expect(result).toEqual(["Aug 25", "Sep 25", "Oct 25", "Apr 26", "May 26", "Jun 26", "Jul 26", "Aug 26"]);
  });

  it("keeps a lone mid-month statement in its own month", () => {
    expect(names("2025-10-10")).toEqual([{ short: "Oct 25", long: "10 October 2025", kind: "unchanged" }]);
  });

  it("keeps the as-of date in every long name and returns one name per date in the order given", () => {
    const dates = ["2026-02-01", "2026-01-15", "2026-03-01"].map(date);
    const labels = statementLabels(dates);
    expect(labels).toHaveLength(3);
    expect(labels[0]?.long).toBe("January 2026 close, exported 1 February 2026");
    expect(labels[1]?.long).toBe("Statement of 15 January 2026");
    expect(labels[2]?.long).toBe("February 2026 close, exported 1 March 2026");
  });

  it("is deterministic and never gives two statements the same period name", () => {
    const sets = [
      ["2025-12-01", "2026-01-01", "2026-01-20", "2026-02-02", "2026-02-20", "2026-03-03"],
      ["2026-05-01", "2026-05-31", "2026-06-01", "2026-07-02", "2026-08-30"],
    ];
    for (const set of sets) {
      const first = statementLabels(set.map(date));
      expect(statementLabels(set.map(date))).toEqual(first);
      const periods = first.filter((label) => label.kind !== "date-only").map((label) => label.short);
      expect(new Set(periods).size).toBe(periods.length);
    }
  });
  it("never puts two monthly exports in one month while leaving the next month empty", () => {
    // 2 March follows a mid-February statement, so it closes February; 1 April then closes March.
    const dates = ["2024-02-18", "2024-03-02", "2024-04-01", "2024-05-31"];
    expect(names(...dates).map((entry) => entry.short)).toEqual(["18 Feb 24", "Feb 24", "Mar 24", "May 24"]);
    expect(reportingMonths(dates.map(date)).map((month) => month - monthSerial(date("2024-02-01")))).toEqual([
      0, 0, 1, 3,
    ]);
  });

  it("keeps daily statements after a month-end close in their own month", () => {
    const dates = ["2026-09-29", "2026-09-30", "2026-10-01", "2026-10-02", "2026-10-15", "2026-10-31"];
    expect(names(...dates).map((entry) => entry.short)).toEqual([
      "29 Sep 26",
      "Sep 26",
      "1 Oct 26",
      "2 Oct 26",
      "15 Oct 26",
      "Oct 26",
    ]);
  });

  it("over many varying cadences, months never run backwards and each month name goes to its last statement", () => {
    let seed = 7;
    const next = (): number => {
      seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648;
      return seed / 2_147_483_648;
    };
    const start = toSpreadsheetSerial(date("2023-01-01"));
    for (let run = 0; run < 400; run++) {
      const dates: IsoDate[] = [];
      let day = start + Math.floor(next() * 20);
      const count = 3 + Math.floor(next() * 20);
      for (let item = 0; item < count; item++) {
        const value = fromSpreadsheetSerial(day, false);
        if (value === null) throw new Error("bad serial");
        dates.push(value);
        day += next() < 0.3 ? 1 + Math.floor(next() * 6) : 20 + Math.floor(next() * 22);
      }
      const months = reportingMonths(dates);
      const labels = statementLabels(dates);
      for (let index = 1; index < months.length; index++)
        expect(months[index] ?? 0).toBeGreaterThanOrEqual(months[index - 1] ?? 0);
      const periods = labels.filter((label) => label.kind !== "date-only").map((label) => label.short);
      expect(new Set(periods).size).toBe(periods.length);
      months.forEach((month, index) => {
        const own = monthSerial(dates[index] ?? dates[0] ?? date("2023-01-01"));
        expect(month === own || month === own - 1).toBe(true);
        if (labels[index]?.kind !== "date-only") expect(months.lastIndexOf(month)).toBe(index);
      });
    }
  });
});
