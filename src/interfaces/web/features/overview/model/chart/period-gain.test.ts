import { expect, it } from "vitest";
import type { IsoDate } from "../../../../../../core/values/iso-date";
import type { EuroCents } from "../../../../../../core/values/money";
import { demoPortfolio } from "../../../../app/demo/demo-portfolio";
import { rangeWindow } from "./chart-range";
import { periodGain } from "./period-gain";

const cents = (...list: number[]) => list as EuroCents[];
const [zero] = cents(0);
const history = {
  dates: ["2026-10-31", "2026-11-30", "2026-12-15"] as IsoDate[],
  values: cents(1000, 1500, 1600),
  invested: cents(900, 1300, 1300),
};
const now = { date: "2026-12-29" as IsoDate, gain: 350 as EuroCents };
const from = (date: string, start: number) => ({ from: date as IsoDate, start, lead: null });

it("is the whole gain where the range has no start or reaches the first statement", () => {
  expect(periodGain({ from: null, start: 0, lead: null }, history, now)).toEqual({ since: null, cents: 350 });
  expect(periodGain(from("2026-10-31", 0), history, now)).toEqual({ since: null, cents: 350 });
});

it("leaves out the money paid in: only the change of the gain counts", () => {
  expect(periodGain(from("2026-11-30", 1), history, now)).toEqual({ since: "2026-11-30", cents: 150 });
});

it("counts from the price the range starts on", () => {
  const [value, invested] = cents(1620, 1300);
  const lead = { date: "2026-12-22" as IsoDate, value: value ?? null, invested: invested ?? null };
  expect(periodGain({ ...from("2026-12-22", 2), lead }, history, now)).toEqual({ since: "2026-12-22", cents: 30 });
});

it("counts from the first statement inside the range where money moved around its start, and says that day", () => {
  const lead = { date: "2026-11-16" as IsoDate, value: zero ?? null, invested: null };
  expect(periodGain({ ...from("2026-11-15", 0), lead }, history, now)).toEqual({ since: "2026-11-30", cents: 150 });
});

it("is not known where nothing inside the range can be counted from", () => {
  const lead = { date: "2026-12-22" as IsoDate, value: zero ?? null, invested: null };
  expect(periodGain({ ...from("2026-12-22", 2), lead }, history, now)).toEqual({ since: "2026-12-22", cents: null });
});

it("agrees with the Year to date gain of the same figures", () => {
  const model = demoPortfolio("typical");
  const { totals } = model;
  if (model.now === null) throw new Error("The demo has statements.");
  const gain = periodGain(
    { ...rangeWindow(model.dates, "YTD"), lead: null },
    { dates: model.dates, values: totals.map(({ value }) => value), invested: totals.map(({ invested }) => invested) },
    model.now,
  );
  expect(gain.cents).toBe(model.now.months.at(-1)?.yearToDateGain);
});
