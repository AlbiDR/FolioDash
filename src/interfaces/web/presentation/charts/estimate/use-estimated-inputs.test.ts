import { describe, expect, it } from "vitest";
import type { ChartSeries } from "../line-chart-geometry";
import { withRecordedSteps } from "./use-estimated-inputs";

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
