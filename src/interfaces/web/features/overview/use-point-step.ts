import type { ComponentProps } from "preact";
import { useLayoutEffect } from "preact/hooks";
import { useChartChoice } from "../../presentation/charts/choices/chart-choices";
import type { LineChart } from "../../presentation/charts/line-chart";
import type { IsoDate } from "../../../../core/values/iso-date";
import { CHART_RANGE_IDS, type ChartRange, isWeeks, hasSeveralPerMonth } from "./model/chart/chart-range";
import { GRANULARITIES, type Granularity, autoGranularity, pageTarget } from "./model/chart/chart-points";

/** A step picked by hand is kept with the period it was picked in; `auto` is the period's own step. */
type HeldStep = `${ChartRange} ${Granularity}` | "auto";
const HELD_STEPS: readonly HeldStep[] = [
  "auto",
  ...CHART_RANGE_IDS.flatMap((range) => GRANULARITIES.map((option): HeldStep => `${range} ${option.id}`)),
];

type StepProps = Pick<ComponentProps<typeof LineChart>, "interval" | "marksDays" | "pageTarget">;

function pointNote(points: Granularity | undefined, market: boolean): string {
  const prices = market ? " Days named Market use published prices." : "";
  const dots = ` The larger and fuller a dot, the surer its value: a statement,${market ? " then a published price," : ""} then an estimate.`;
  if (points === undefined) return prices;
  if (points === "day") return `${prices}${dots}`;
  return `${prices}${dots} Each point is ${points === "week" ? "a Sunday" : "the last day of a month"}. Where that day has no statement${market ? " or published price" : ""}, it is an estimate.`;
}

/**
 * The point step of a line chart (portfolio-mobile-redesign.md, Performance): what one point stands for: a day, a
 * week or a month. It is offered only where a month holds several points: several statements, or published prices. Each period has its own step. One picked by hand
 * holds until another period is picked, across pages, so the Portfolio and a fund's page share it (owner, 2026-12-26).
 * `step` is the step in force (a day where it is not offered) and `chartProps` is what the line chart needs
 * to draw and page by it.
 */
export function usePointStep(
  dates: readonly IsoDate[],
  range: ChartRange,
  /** Whether published prices give days between the statements a point of their own. */
  market = false,
): {
  /** What one point stands for. */
  readonly step: Granularity;
  /** What the chart's note adds about its points, starting with a space, or nothing. */
  readonly note: string;
  readonly chartProps: StepProps;
} {
  const [held, setHeld] = useChartChoice<HeldStep>("points", HELD_STEPS, "auto");
  // A step picked in another period is out of force in the same render as the new period, so the line moves once,
  // straight to the period's own step. It is then forgotten, so coming back to that period does not revive it.
  const picked = GRANULARITIES.find((option) => held === `${range} ${option.id}`)?.id;
  const stale = held !== "auto" && picked === undefined;
  useLayoutEffect(() => {
    if (stale) setHeld("auto");
  }, [stale]);
  const points = market || hasSeveralPerMonth(dates) ? (picked ?? autoGranularity(range)) : undefined;
  return {
    step: points ?? "day",
    note: `${pointNote(points, market)}${isWeeks(range) ? " The scale fits the value alone, so small moves are easy to see." : ""}`,
    chartProps:
      points === undefined
        ? {}
        : {
            interval: {
              value: points,
              options: GRANULARITIES.map((option) => ({
                id: option.id,
                label: [option.label, option.label.slice(0, 1)],
              })),
              onChange: (id: string) => {
                setHeld(`${range} ${id as Granularity}`);
              },
            },
            marksDays: points === "day",
            pageTarget: (time: number, direction: 1 | -1) => pageTarget(time, direction, points),
          },
  };
}
