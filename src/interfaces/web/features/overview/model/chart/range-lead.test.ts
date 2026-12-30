import { expect, it } from "vitest";
import { type IsoDate, utcMidnight } from "../../../../../../core/values/iso-date";
import type { EstimatedGapPath } from "../../../../presentation/charts/estimate/estimated-gap";
import { startingAt } from "./range-lead";

const at = (date: string): number => utcMidnight(date as IsoDate);
const day = (date: string, cents: number) => ({ time: at(date), cents, priced: 1, held: 1 });
const DAYS = [day("2026-12-18", 1010), day("2026-12-22", 1020), day("2026-12-23", 1030), day("2026-12-29", 1040)];
/** The days after the last statement, 15 December, to the newest price. */
const tail: EstimatedGapPath = {
  start: at("2026-12-15"),
  middle: at("2026-12-15"),
  end: at("2026-12-29"),
  startCents: 1000,
  middleCents: 1040,
  beforeCashCents: 1040,
  endCents: 1040,
  heldNetInvestedCents: 900,
  days: DAYS,
  known: DAYS,
  tail: true,
};
const series = [
  { id: "value", label: "Value", points: [{ time: at("2026-12-15"), value: 10 }] },
  { id: "invested", label: "Net invested", dashed: true, points: [{ time: at("2026-12-15"), value: 9 }] },
];
const chart = { paths: [tail], series, observations: series };

it("starts on the first price inside the range and never on the statement before it", () => {
  const cut = startingAt(chart, "2026-12-20" as IsoDate);
  expect(cut.lead).toEqual({ date: "2026-12-22", value: 1020, invested: 900 });
  expect(cut.paths[0]).toMatchObject({ start: at("2026-12-22"), startCents: 1020, end: at("2026-12-29") });
  expect(cut.paths[0]?.days?.map(({ time }) => time)).toEqual([at("2026-12-23"), at("2026-12-29")]);
  expect(cut.series.map(({ points }) => points)).toEqual([
    [{ time: at("2026-12-22"), value: 10.2, role: "estimate", detail: "Market" }],
    [{ time: at("2026-12-22"), value: 9 }],
  ]);
});

it("changes nothing where the range starts on a statement or has no start", () => {
  expect(startingAt(chart, "2026-12-15" as IsoDate)).toMatchObject({ paths: [tail], series, lead: null });
  expect(startingAt(chart, null)).toMatchObject({ paths: [tail], series, lead: null });
});

it("draws no net invested on a day when it is not known", () => {
  const moved = { ...chart, paths: [{ ...tail, heldNetInvestedCents: null }] };
  const cut = startingAt(moved, "2026-12-20" as IsoDate);
  expect(cut.lead?.invested).toBeNull();
  expect(cut.series[1]?.points).toEqual([]);
});
