import { describe, expect, it } from "vitest";
import type { ChartSeries } from "../line-chart-geometry";
import type { EstimatedGapPath } from "./estimated-gap";
import { withRecordedSteps, withTail } from "./use-estimated-inputs";

const point = (time: number, value: number) => ({ time, value });
const value: ChartSeries = { id: "value", label: "Portfolio value", points: [point(30, 130)] };
const invested: ChartSeries = { id: "invested", label: "Net invested", dashed: true, points: [point(30, 100)] };
const recordedInvested: ChartSeries = {
  id: "invested",
  label: "Net invested",
  dashed: true,
  points: [point(1, 90), point(15, 90), point(30, 100)],
};
const recordedValue: ChartSeries = { id: "value", label: "Portfolio value", points: [point(1, 120), point(15, 125)] };

describe("withRecordedSteps", () => {
  it("draws net invested through every recorded observation, so a short range at a coarse step still has a line", () => {
    const [shown, dashed] = withRecordedSteps([value, invested], [recordedValue, recordedInvested]);
    expect(shown).toBe(value);
    expect(dashed?.points).toHaveLength(3);
  });

  it("leaves a dashed series with no recorded counterpart as it is", () => {
    const other: ChartSeries = { id: "other", label: "Other", dashed: true, points: [point(2, 5)] };
    expect(withRecordedSteps([other], [recordedInvested])[0]).toBe(other);
  });
});

describe("withTail", () => {
  it("ends the value and the money put in at the newest published price, and leaves other lines alone", () => {
    const day = { time: 40, cents: 140_00, priced: 1, held: 2 };
    const tail = {
      start: 30,
      middle: 30,
      end: 40,
      startCents: 130_00,
      middleCents: 140_00,
      beforeCashCents: 140_00,
      endCents: 140_00,
      days: [day],
      known: [day],
      tail: true,
    } as unknown as EstimatedGapPath;
    const other: ChartSeries = { id: "other", label: "Other", points: [point(30, 5)] };
    const [shown, dashed, kept] = withTail([value, invested, other], tail);
    expect(shown?.points.at(-1)).toEqual({ time: 40, value: 140, role: "estimate", detail: "Market · 1 of 2 funds" });
    expect(dashed?.points.at(-1)).toEqual({ time: 40, value: 100 });
    expect(kept).toBe(other);
    expect(withTail([value], undefined)[0]).toBe(value);
  });
});
