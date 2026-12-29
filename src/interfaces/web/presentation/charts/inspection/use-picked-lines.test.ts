import { expect, it } from "vitest";
import type { ChartSeries } from "../line-chart-geometry";
import { linesToFit } from "./use-picked-lines";

const line = (id: string, values: readonly (number | null)[], companionOf?: string): ChartSeries => ({
  id,
  label: id,
  points: values.map((value, time) => ({ time, value })),
  ...(companionOf === undefined ? {} : { companionOf }),
});
const series = [
  line("a-invested", [80, 80], "a"),
  line("a", [90, 95]),
  line("sold", [0, null]),
  line("b", [9000, 9500]),
];

it("fits the picked lines and what goes with them", () => {
  expect(linesToFit(series, new Set(["a"]))).toEqual(new Set(["a-invested", "a"]));
  expect(linesToFit(series, new Set(["a", "sold"]))).toEqual(new Set(["a-invested", "a", "sold"]));
});

it("fits nothing while none is picked, or while the picked lines give no scale", () => {
  expect(linesToFit(series, new Set())).toBeUndefined();
  expect(linesToFit(series, new Set(["sold"]))).toBeUndefined();
});
