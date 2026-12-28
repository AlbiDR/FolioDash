import { expect, it } from "vitest";
import { date } from "../../../tests/fixtures/ledger-builders";
import { missingMonths } from "./missing-months";

const of = (...days: readonly string[]) => missingMonths(days.map(date));

it("names the months between two statements that have none, in any order, over a new year and in February", () => {
  expect(of("2026-04-30", "2026-01-31", "2026-02-10", "2026-02-28")).toEqual([
    { from: "2026-03-31", to: "2026-03-31" },
  ]);
  expect(of("2025-11-30", "2026-03-01")).toEqual([{ from: "2025-12-31", to: "2026-02-28" }]);
});
it("says nothing before the first, after the last, or where every month has one", () => {
  expect(of()).toEqual([]);
  expect(of("2026-01-31")).toEqual([]);
  expect(of("2025-12-31", "2026-01-01", "2026-02-28")).toEqual([]);
});
