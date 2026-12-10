import { describe, expect, it } from "vitest";
import {
  addDays,
  compareIsoDates,
  dateDigitParts,
  dayNumber,
  daysBetween,
  daysInMonth,
  formatDateDigits,
  formatDateLong,
  formatDateBrief,
  formatDateShort,
  formatDayMonth,
  formatMonthShort,
  formatMonthYear,
  formatWeekday,
  formatWeekdayDateLong,
  formatWeekdayDayMonth,
  fromDayNumber,
  fromSpreadsheetSerial,
  MONTH_NAMES,
  mondayOf,
  monthKey,
  monthSerial,
  monthStart,
  parseBankDate,
  parseIsoDate,
  SHORT_MONTH_NAMES,
  toIsoDate,
  toSpreadsheetSerial,
  utcMidnight,
} from "./iso-date";

const MAX_SERIAL = 3000 * 12;

function date(text: string) {
  const result = parseIsoDate(text);
  if (result === null) throw new Error(`not a date: ${text}`);
  return result;
}

describe("parseIsoDate", () => {
  it.each(["2026-11-01", "2028-02-29", "2000-02-29", "1900-01-01", "2999-12-31"])("accepts %s", (text) => {
    expect(parseIsoDate(text)).toBe(text);
  });

  it("ignores surrounding spaces", () => {
    expect(parseIsoDate(" 2026-11-01 ")).toBe("2026-11-01");
  });

  it.each([
    "",
    "2026-02-29",
    "1900-02-29",
    "2026-13-01",
    "2026-00-10",
    "2026-04-31",
    "2026-4-1",
    "20261101",
    "01/11/2026",
    "1899-12-31",
    "3000-01-01",
    "2026-11-01T10:00:00Z",
  ])("rejects %j", (text) => {
    expect(parseIsoDate(text)).toBeNull();
  });
});

describe("parseBankDate", () => {
  it("reads the day-first bank form", () => {
    expect(parseBankDate("01/02/2025")).toBe("2025-02-01");
    expect(parseBankDate("15/03/2025")).toBe("2025-03-15");
  });

  it.each(["", "1/2/2025", "31/04/2025", "07/13/2025", "2025-02-01", "01-02-2025", "01/02/25"])(
    "rejects %j",
    (text) => {
      expect(parseBankDate(text)).toBeNull();
    },
  );
});

describe("fromSpreadsheetSerial", () => {
  it("converts 1900-system serials", () => {
    expect(fromSpreadsheetSerial(45689, false)).toBe("2025-02-01");
    expect(fromSpreadsheetSerial(46327, false)).toBe("2026-11-01");
    expect(fromSpreadsheetSerial(61, false)).toBe("1900-03-01");
    expect(fromSpreadsheetSerial(36585, false)).toBe("2000-02-29");
  });

  it("converts 1904-system serials", () => {
    expect(fromSpreadsheetSerial(45689 - 1462, true)).toBe("2025-02-01");
  });

  it.each([60, 0, -5, 1.5, Number.NaN])("rejects serial %s", (serial) => {
    expect(fromSpreadsheetSerial(serial, false)).toBeNull();
  });
});

describe("toIsoDate", () => {
  it("builds from parts and rejects impossible ones", () => {
    expect(toIsoDate(2026, 11, 1)).toBe("2026-11-01");
    expect(toIsoDate(2026, 2, 29)).toBeNull();
    expect(toIsoDate(2026.5, 1, 1)).toBeNull();
  });
});

describe("ordering and months", () => {
  it("sorts chronologically as plain text", () => {
    const shuffled = ["2026-01-05", "2025-12-31", "2026-01-04", "2025-02-01", "2026-11-01"];
    expect([...shuffled].sort()).toEqual(["2025-02-01", "2025-12-31", "2026-01-04", "2026-01-05", "2026-11-01"]);
  });

  it("compares dates", () => {
    expect(compareIsoDates(date("2026-01-01"), date("2026-01-02"))).toBe(-1);
    expect(compareIsoDates(date("2026-01-02"), date("2026-01-01"))).toBe(1);
    expect(compareIsoDates(date("2026-01-01"), date("2026-01-01"))).toBe(0);
  });

  it("counts consecutive months across a year end", () => {
    expect(monthSerial(date("2026-01-15")) - monthSerial(date("2025-12-31"))).toBe(1);
    expect(monthSerial(date("2026-11-01")) - monthSerial(date("2026-10-03"))).toBe(1);
    expect(monthSerial(date("2026-08-31")) - monthSerial(date("2026-08-01"))).toBe(0);
  });

  it("groups by calendar month", () => {
    expect(monthKey(date("2026-08-14"))).toBe("2026-08");
  });

  it("knows month lengths, leap years included", () => {
    expect([1, 2, 4, 12].map((month) => daysInMonth(2026, month))).toEqual([31, 28, 30, 31]);
    expect([2024, 2000, 1900].map((year) => daysInMonth(year, 2))).toEqual([29, 29, 28]);
  });

  it("returns the first day of a numbered month", () => {
    expect(monthStart(monthSerial(date("2026-01-20")) - 1)).toBe("2025-12-01");
    expect(monthStart(MAX_SERIAL)).toBeNull();
  });

  it("counts days from 1970 and back, matching the spreadsheet serial", () => {
    expect(dayNumber(date("1970-01-01"))).toBe(0);
    expect(dayNumber(date("2024-03-01")) - dayNumber(date("2024-02-28"))).toBe(2);
    expect(fromDayNumber(dayNumber(date("2026-12-07")) + 25)).toBe("2027-01-01");
    expect(toSpreadsheetSerial(date("2026-12-07"))).toBe(dayNumber(date("2026-12-07")) + 25569);
    expect(fromDayNumber(dayNumber(date("2999-12-31")) + 1)).toBeNull();
  });
});

describe("display", () => {
  it("spells the month in full", () => {
    expect(formatDateLong(date("2026-11-01"))).toBe("1 November 2026");
    expect(formatDateLong(date("2025-02-01"))).toBe("1 February 2025");
    expect(formatMonthYear(date("2025-02-01"))).toBe("February 2025");
  });

  it("shortens the month, never the day or year, for a narrow reading", () => {
    expect(formatDateShort(date("2026-11-01"))).toBe("01 Nov 2026");
    expect(formatDateShort(date("2025-09-30"))).toBe("30 Sep 2025");
  });
  it("writes the brief date with a short month and no leading zero", () => {
    expect(formatDateBrief(date("2026-12-08"))).toBe("8 Dec 2026");
    expect(formatDateBrief(date("2025-07-15"))).toBe("15 Jul 2025");
  });

  it("gives a chart's day two digits, so days, months and years line up from one reading to the next", () => {
    expect(formatDateDigits(date("2026-11-01"))).toBe("01 November 2026");
    expect(formatDateDigits(date("2025-09-30"))).toBe("30 September 2025");
    expect(dateDigitParts(date("2026-05-07"))).toEqual({ day: "07", month: "May", year: "2026" });
    expect(dateDigitParts(date("2026-09-04"), "short")).toEqual({ day: "04", month: "Sep", year: "2026" });
    expect(dateDigitParts(date("2026-09-04"), "long").month).toBe("September");
  });

  it("puts the weekday before a day-first date, with no comma", () => {
    expect(formatWeekday(date("2026-12-06"))).toBe("Sun");
    expect(formatWeekdayDayMonth(date("2026-12-04"))).toBe("Fri 4 Dec");
    expect(formatWeekdayDayMonth(date("2026-11-30"))).toBe("Mon 30 Nov");
    expect(formatWeekdayDateLong(date("2026-12-06"))).toBe("Sun 6 December 2026");
    expect(formatWeekdayDateLong(date("2024-02-29"))).toBe("Thu 29 February 2024");
  });

  it("spells every month", () => {
    const names = Array.from({ length: 12 }, (_, index) =>
      formatMonthYear(date(`2026-${String(index + 1).padStart(2, "0")}-01`)),
    );
    expect(names).toEqual([
      "January 2026",
      "February 2026",
      "March 2026",
      "April 2026",
      "May 2026",
      "June 2026",
      "July 2026",
      "August 2026",
      "September 2026",
      "October 2026",
      "November 2026",
      "December 2026",
    ]);
  });
});

describe("formatMonthShort", () => {
  it("gives a three-letter month and a two-digit year for a column heading", () => {
    expect(formatMonthShort(date("2026-11-01"))).toBe("Nov 26");
    expect(formatMonthShort(date("2025-02-01"))).toBe("Feb 25");
  });
});

// The interface built these by slicing strings into Date.UTC; each helper must give the same answer on every day.
describe("day arithmetic the interface shares", () => {
  const utc = (value: string): number =>
    Date.UTC(Number(value.slice(0, 4)), Number(value.slice(5, 7)) - 1, Number(value.slice(8, 10)));
  const days: string[] = [];
  for (let time = Date.UTC(1960, 0, 1); time <= Date.UTC(2040, 0, 1); time += 86_400_000 * 13)
    days.push(new Date(time).toISOString().slice(0, 10));

  it("puts each date at the UTC midnight Date.UTC gives", () => {
    for (const day of days) expect(utcMidnight(date(day))).toBe(utc(day));
  });

  it("counts calendar days between dates as the timestamp difference did", () => {
    for (const [index, day] of days.entries()) {
      const later = days[Math.min(days.length - 1, index + 7)] ?? day;
      expect(daysBetween(date(day), date(later))).toBe(Math.round((utc(later) - utc(day)) / 86_400_000));
    }
    expect(daysBetween(date("2026-01-31"), date("2026-02-28"))).toBe(28);
  });

  it("adds days across month, year and leap-day boundaries", () => {
    for (const day of days) {
      const moved = new Date(utc(day) + 45 * 86_400_000).toISOString().slice(0, 10);
      expect(addDays(date(day), 45)).toBe(moved);
    }
    expect(addDays(date("2024-02-28"), 1)).toBe("2024-02-29");
  });

  it("finds the Monday of each week, including weeks before 1970", () => {
    for (const day of days) {
      const moment = new Date(utc(day));
      moment.setUTCDate(moment.getUTCDate() - ((moment.getUTCDay() + 6) % 7));
      expect(mondayOf(date(day))).toBe(moment.toISOString().slice(0, 10));
    }
  });

  it("labels a day and short month as the headline and week labels did", () => {
    expect(formatDayMonth(date("2026-09-28"))).toBe("28 Sep");
    expect(formatDayMonth(date("2026-03-01"))).toBe("1 Mar");
    expect(SHORT_MONTH_NAMES).toEqual(MONTH_NAMES.map((name) => name.slice(0, 3)));
    expect(SHORT_MONTH_NAMES[8]).toBe("Sep");
  });
});
