// A step picked by hand holds until another period is picked; the period's own step is then in force at once.
import { render } from "preact";
import { afterEach, beforeEach, expect, it } from "vitest";
import { parseIsoDate } from "../../../../core/values/iso-date";
import type { ChartRange } from "../../features/overview/model/chart/chart-range";
import { usePointStep } from "../../features/overview/use-point-step";

const host = document.createElement("div");
document.body.append(host);
const dates = ["2026-01-05", "2026-01-12", "2026-02-02"].flatMap((day) => parseIsoDate(day) ?? []);
/** Every step the chart was drawn with, in order. */
let drawn: (string | undefined)[] = [];
let pick: (id: string) => void = () => undefined;

function Chart(props: { readonly range: ChartRange }): null {
  const step = usePointStep(dates, props.range);
  drawn.push(step.points);
  pick = (id) => step.chartProps(new Map()).interval?.onChange(id);
  return null;
}
/** Draws a page of the app with a chart in `range`; another `page` is another chart, mounted afresh. */
async function show(range: ChartRange, page = "portfolio"): Promise<void> {
  render(<Chart key={page} range={range} />, host);
  await new Promise((done) => setTimeout(done, 20));
}
async function press(id: string): Promise<void> {
  pick(id);
  await new Promise((done) => setTimeout(done, 20));
}
const now = (): string | undefined => drawn.at(-1);

beforeEach(() => {
  sessionStorage.clear();
  drawn = [];
});
afterEach(() => {
  render(null, host);
});

it("holds a picked step across pages and a second press of the same period", async () => {
  await show("1M");
  expect(now()).toBe("day");
  await press("month");
  await show("1M");
  expect(now()).toBe("month");
  await show("1M", "fund");
  expect(now()).toBe("month");
});

it("goes straight to the new period's own step, never through the picked one, and forgets it", async () => {
  await show("1M");
  await press("month");
  drawn = [];
  await show("6M");
  expect(new Set(drawn)).toEqual(new Set(["week"]));
  await show("1M", "fund");
  expect(now()).toBe("day");
});
