import { describe, expect, it } from "vitest";
import { type IsoDate, parseIsoDate } from "../../../../../../core/values/iso-date";
import { YEAR_TO_DATE_GAIN } from "../../../../presentation/figures/gain-names";
import { type ChartRange, availableRanges, rangeWindow, resolveRange } from "./chart-range";

const dates = [
  "2025-07-01",
  "2025-08-01",
  "2025-09-01",
  "2025-10-10",
  "2025-11-02",
  "2026-06-08",
  "2026-10-03",
  "2026-11-01",
].map((text) => parseIsoDate(text) as NonNullable<ReturnType<typeof parseIsoDate>>);

const history = (...list: string[]) => list as IsoDate[];
const startOf = (list: readonly IsoDate[], range: ChartRange, priced?: IsoDate) =>
  list[rangeWindow(list, range, priced).start];

describe("rangeWindow, one statement a month", () => {
  it("starts at the first statement for All and for an empty history", () => {
    expect(rangeWindow(dates, "All")).toEqual({ from: null, start: 0 });
    expect(rangeWindow([], "1Y")).toEqual({ from: null, start: 0 });
  });

  it("counts months from closing to closing, whatever day they were made", () => {
    expect(rangeWindow(dates, "1M")).toEqual({ from: "2026-10-01", start: 6 });
    // No statement closes July, so the first one after it opens the three months.
    expect(startOf(dates, "3M")).toBe("2026-10-03");
    expect(startOf(dates, "6M")).toBe("2026-06-08");
    expect(startOf(dates, "1Y")).toBe("2025-11-02");
    expect(rangeWindow(history("2026-09-01", "2026-10-02"), "1M")).toEqual({ from: "2026-09-01", start: 0 });
  });

  it("shows everything when the history is shorter than the range", () => {
    expect(startOf(dates.slice(0, 3), "1Y")).toBe("2025-07-01");
  });
});

describe("rangeWindow, multiple statements a month", () => {
  const often = history(
    "2026-10-31",
    "2026-11-13",
    "2026-11-15",
    "2026-11-30",
    "2026-12-08",
    "2026-12-10",
    "2026-12-15",
  );

  it("starts on the same day so many days or months earlier", () => {
    expect(rangeWindow(often, "1W")).toEqual({ from: "2026-12-08", start: 4 });
    expect(rangeWindow(often, "2W")).toEqual({ from: "2026-12-01", start: 4 });
    expect(rangeWindow(often, "1M")).toEqual({ from: "2026-11-15", start: 2 });
  });

  it("takes the last day of a shorter month", () => {
    const list = history("2026-02-10", "2026-02-28", "2026-03-10", "2026-03-31");
    expect(rangeWindow(list, "1M").from).toBe("2026-02-28");
  });
});

describe("rangeWindow, with published prices", () => {
  const list = history("2026-10-31", "2026-11-30", "2026-12-15");
  const newest = "2026-12-29" as IsoDate;

  it("ends every range at the newest price and never at the last statement", () => {
    // Regression: one week once ran from 9 to 29 December, seven days before the statement.
    expect(rangeWindow(list, "1W", newest).from).toBe("2026-12-22");
    expect(rangeWindow(list, "1M", newest).from).toBe("2026-11-29");
  });

  it("reads the statement before the range, which the prices go on from", () => {
    expect(startOf(list, "1M", newest)).toBe("2026-10-31");
    // After the last statement, the stretch that leads to it is read too: without it there is nothing to go on from.
    expect(startOf(list, "1W", newest)).toBe("2026-11-30");
    expect(startOf(list, "2W", newest)).toBe("2026-11-30");
    expect(rangeWindow(list, "2W", newest).from).toBe("2026-12-15");
  });

  it("offers weeks that hold no statement at all", () => {
    expect(availableRanges(list, newest).map(({ id }) => id)).toEqual(["1W", "2W", "1M", "All"]);
  });
});

describe("Year to date", () => {
  it("starts on 31 December, as the Year to date gain does", () => {
    const list = history("2025-06-01", "2025-12-20", "2026-02-01", "2026-11-01");
    expect(startOf(list, "YTD")).toBe("2025-12-20");
    expect(rangeWindow(list, "YTD").from).toBe("2025-12-31");
    expect(startOf(history("2025-11-30", "2026-01-02", "2026-01-31"), "YTD")).toBe("2025-11-30");
  });

  it("starts on the year's first statement when nothing is known before it", () => {
    expect(startOf(history("2026-03-15", "2026-11-15"), "YTD")).toBe("2026-03-15");
  });

  it("follows a price of the new year", () => {
    const list = history("2025-11-30", "2026-12-15");
    expect(rangeWindow(list, "YTD", "2027-01-05" as IsoDate).from).toBe("2026-12-31");
    // The stretch that leads to the last statement is read too: without it there is nothing to go on from.
    expect(startOf(list, "YTD", "2027-01-05" as IsoDate)).toBe("2025-11-30");
  });
});

describe("availableRanges", () => {
  const ids = (list: readonly string[]) =>
    availableRanges(list.map((text) => parseIsoDate(text) as NonNullable<ReturnType<typeof parseIsoDate>>)).map(
      (option) => option.id,
    );

  it("offers only All for a single statement", () => {
    expect(ids(["2026-11-01"])).toEqual(["All"]);
  });

  it("hides ranges the history cannot fill", () => {
    expect(ids(["2026-10-01", "2026-11-01"])).toEqual(["1M", "All"]);
    // A range with one statement in it has no line to draw.
    expect(ids(["2026-05-01", "2026-08-01", "2026-11-01"])).toEqual(["3M", "6M", "All"]);
    expect(ids(["2025-11-01", "2026-11-01"])).toEqual(["YTD", "1Y", "All"]);
    expect(ids(["2023-11-01", "2026-06-01", "2026-11-01"])).toEqual(["6M", "YTD", "1Y", "3Y", "All"]);
  });

  it("offers YTD only when it differs from All, as 31 December has a value once anything is known before it", () => {
    expect(ids(["2026-01-05", "2026-11-01"])).not.toContain("YTD");
    expect(ids(["2025-12-01", "2026-01-05"])).toContain("YTD");
    expect(ids(["2025-06-01", "2026-03-01", "2026-11-01"])).toContain("YTD");
  });

  it("writes Year to date as the gains do, and keeps the id a device may have saved", () => {
    const options = availableRanges(dates);
    const toDate = options.find((option) => option.id === "YTD");
    expect(toDate?.label).toEqual([YEAR_TO_DATE_GAIN[1], YEAR_TO_DATE_GAIN[2]]);
  });

  it("falls back to All when the chosen range is not available", () => {
    const list = dates.slice(0, 3);
    expect(resolveRange("3Y", list)).toBe("All");
    expect(resolveRange("All", list)).toBe("All");
  });
});
