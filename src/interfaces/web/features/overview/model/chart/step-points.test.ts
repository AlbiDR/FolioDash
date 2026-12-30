import { describe, expect, it } from "vitest";
import type { MarketDay, MarketLine } from "../../../../../../core/prices/market-days";
import { type IsoDate, addDays, utcMidnight } from "../../../../../../core/values/iso-date";
import type { EuroCents } from "../../../../../../core/values/money";
import { estimatedGaps } from "../../../../presentation/charts/estimate/estimated-gap";
import type { ChartPoint } from "../../../../presentation/charts/line-chart-geometry";
import type { Granularity } from "./chart-points";
import { chartLine, stepDates } from "./step-points";

const at = (date: string): number => utcMidnight(date as IsoDate);
const text = (time: number): string => new Date(time).toISOString().slice(0, 10);

/** Statements worth so many euros with so much put in, and a price for every weekday of `priced`. */
function lineOf(
  statements: readonly (readonly [date: string, value: number | null, invested: number])[],
  step: Granularity,
  options: { readonly from?: string; readonly priced?: readonly [from: string, to: string]; readonly some?: true } = {},
) {
  const dates = statements.map(([date]) => date as IsoDate);
  const days: MarketDay[] = [];
  if (options.priced !== undefined)
    for (let date = options.priced[0]; date <= options.priced[1]; date = addDays(date as IsoDate, 1) as string)
      if (![0, 6].includes(new Date(date).getUTCDay()) && !dates.includes(date as IsoDate))
        days.push({ time: at(date), cents: 2000_00, priced: options.some ? 1 : 2, held: 2 });
  const line: MarketLine = {
    sharesKept: dates.map(() => true),
    stretches: dates.flatMap((date, index) => {
      const end = dates[index + 1] === undefined ? null : at(dates[index + 1] as string);
      const inside = days.filter(({ time }) => time > at(date) && (end === null || time < end));
      return inside.length === 0 ? [] : [{ start: at(date), end, days: inside }];
    }),
  };
  const paths = estimatedGaps(
    statements.map(([date, value, invested], index) => ({
      time: at(date),
      valueCents: value === null ? null : value * 100,
      netInvestedCents: invested * 100,
      cashUnmoved: statements[index - 1]?.[2] === invested,
    })),
    true,
  );
  const series = [
    {
      id: "value",
      label: "Value",
      points: statements.map(([date, value]): ChartPoint => ({ time: at(date), value, role: "statement" })),
    },
    {
      id: "invested",
      label: "Net invested",
      dashed: true,
      points: statements.map(([date, , invested]): ChartPoint => ({ time: at(date), value: invested })),
    },
  ];
  const chart = chartLine(
    { dates },
    { paths, series, observations: series },
    {
      line: options.priced === undefined ? undefined : line,
      invested: ((statements.at(-1)?.[2] ?? 0) * 100) as EuroCents,
    },
    { from: (options.from as IsoDate | undefined) ?? null, step },
  );
  const [value, invested] = chart.series;
  return {
    ...chart,
    value: (value?.points ?? []).map((point) => [text(point.time), point.detail ?? point.role]),
    invested: (invested?.points ?? []).map((point) => [text(point.time), point.value]),
  };
}

describe("the dates of a step", () => {
  const between = (first: string, last: string, step: "week" | "month") =>
    stepDates(at(first), at(last), step).map(text);

  it("are the last day of every month between the two ends", () => {
    // 31 January and 28 February 2026 are Saturdays, 31 May is a Sunday.
    expect(between("2026-01-15", "2026-06-10", "month")).toEqual([
      ...["2026-01-31", "2026-02-28", "2026-03-31", "2026-04-30", "2026-05-31"],
    ]);
    expect(between("2026-12-15", "2027-01-15", "month")).toEqual(["2026-12-31"]);
  });

  it("are the Sunday of every week", () => {
    expect(between("2026-03-02", "2026-03-18", "week")).toEqual(["2026-03-08", "2026-03-15"]);
  });

  it("are never a statement of another day nor a weekday before it (owner, 2026-12-30)", () => {
    const chart = lineOf(
      [
        ["2026-11-30", 2000, 900],
        ["2026-12-05", 2000, 900],
        ["2026-12-13", 2000, 900],
      ],
      "week",
      { priced: ["2026-12-01", "2026-12-29"] },
    );
    const sundays = ["2026-12-06", "2026-12-13", "2026-12-20", "2026-12-27"];
    expect(chart.value.map(([date]) => date)).toEqual(["2026-11-30", ...sundays, "2026-12-29"]);
    // The line begins and ends on other days, which are no points of a week.
    const points = chart.series[0]?.points ?? [];
    expect(points.filter(({ offStep }) => offStep !== true).map(({ time }) => text(time))).toEqual(sundays);
  });

  it("leave out a period whose last day is an end of the line", () => {
    expect(between("2026-01-31", "2026-02-10", "month")).toEqual([]);
    expect(between("2026-01-15", "2026-01-31", "month")).toEqual([]);
    expect(between("2026-01-15", "2026-01-30", "month")).toEqual([]);
  });
});

describe("the points of a step", () => {
  const MONTHLY = [
    ["2026-01-10", 1000, 900],
    ["2026-02-10", 1010, 900],
    ["2026-03-31", 1030, 900],
    ["2026-04-12", 1040, 900],
  ] as const;

  it("name the date and say where its value is an estimate, a statement or a published price", () => {
    expect(lineOf(MONTHLY, "month").value).toEqual([
      ["2026-01-10", "statement"],
      ["2026-01-31", "Estimated"],
      ["2026-02-28", "Estimated"],
      ["2026-03-31", "statement"],
      ["2026-04-12", "statement"],
    ]);
    const priced = lineOf(MONTHLY, "month", { priced: ["2026-02-20", "2026-05-20"] });
    expect(priced.value).toEqual([
      ["2026-01-10", "statement"],
      ["2026-01-31", "Estimated"],
      ["2026-02-28", "Estimated"],
      ["2026-03-31", "statement"],
      ["2026-04-30", "Market"],
      ["2026-05-20", "Market"],
    ]);
    expect(lineOf(MONTHLY, "month", { priced: ["2026-02-20", "2026-05-20"], some: true }).value[4]?.[1]).toBe(
      "Market · 1 of 2 funds",
    );
  });

  it("read an estimate on the daily line, between the values around it", () => {
    const point = lineOf(MONTHLY, "month").series[0]?.points[1];
    expect(point?.value).toBeGreaterThan(1000);
    expect(point?.value).toBeLessThan(1010);
  });

  it("draw a month by the month as one line, over the statements between (owner, 2026-12-30)", () => {
    const chart = lineOf(
      [
        ["2026-11-15", 1990, 900],
        ["2026-12-01", 1995, 900],
        ["2026-12-15", 2005, 900],
      ],
      "month",
      { from: "2026-11-29", priced: ["2026-11-16", "2026-12-29"] },
    );
    expect(chart.value).toEqual([
      ["2026-11-30", "Market"],
      ["2026-12-29", "Market"],
    ]);
    expect(chart.paths).toHaveLength(1);
    expect(chart.invested).toEqual([
      ["2026-11-30", 900],
      ["2026-12-29", 900],
    ]);
  });

  it("counts money at the next point, and leaves net invested out on a day it is not known", () => {
    const chart = lineOf(
      [
        ["2026-01-10", 1000, 900],
        ["2026-02-10", 1510, 1400],
        ["2026-03-10", 1520, 1400],
      ],
      "month",
    );
    expect(chart.invested).toEqual([
      ["2026-01-10", 900],
      ["2026-02-28", 1400],
      ["2026-03-10", 1400],
    ]);
    const [first, second] = chart.paths;
    expect(first?.endCents).toBe(first?.beforeCashCents);
    // The 500 paid in is a step at the end of February, not a gain on the way there.
    expect((second?.endCents ?? 0) - (second?.beforeCashCents ?? 0)).toBeCloseTo(500_00, 6);
    expect(chart.paths.map(({ heldNetInvestedCents }) => heldNetInvestedCents)).toEqual([null, null, 1400_00]);
  });

  it("stops where the line does and starts again after it", () => {
    const chart = lineOf(
      [
        ["2026-01-10", 1000, 900],
        ["2026-02-10", 1010, 900],
        ["2026-03-10", null, 0],
        ["2026-04-10", 500, 500],
        ["2026-05-10", 510, 500],
      ],
      "month",
    );
    expect(chart.value.map(([date]) => date)).toEqual([
      ...["2026-01-10", "2026-01-31", "2026-02-10", "2026-04-10", "2026-04-30", "2026-05-10"],
    ]);
    expect(chart.paths.some(({ start }) => text(start) === "2026-02-10")).toBe(false);
  });

  it("keep a line of two statements a day apart, and one of a single statement", () => {
    const close = [
      ["2026-03-10", 1000, 900],
      ["2026-03-11", 1001, 900],
    ] as const;
    expect(lineOf(close, "month").value).toHaveLength(2);
    expect(lineOf(close.slice(0, 1), "week").value).toHaveLength(1);
  });
});
