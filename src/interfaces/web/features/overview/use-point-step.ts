import type { ComponentProps } from "preact";
import { useLayoutEffect } from "preact/hooks";
import { countOf } from "../../presentation/count-text";
import { useChartChoice } from "../../presentation/charts/choices/chart-choices";
import type { LineChart } from "../../presentation/charts/line-chart";
import type { IsoDate } from "../../../../core/values/iso-date";
import { CHART_RANGE_IDS, type ChartRange } from "./model/chart/chart-range";
import {
  GRANULARITIES,
  type Granularity,
  type PointBucket,
  autoGranularity,
  hasSeveralPerMonth,
  pageTarget,
} from "./model/chart/chart-points";

/** A step picked by hand is kept with the period it was picked in; `auto` is the period's own step. */
type HeldStep = `${ChartRange} ${Granularity}` | "auto";
const HELD_STEPS: readonly HeldStep[] = [
  "auto",
  ...CHART_RANGE_IDS.flatMap((range) => GRANULARITIES.map((option): HeldStep => `${range} ${option.id}`)),
];

type StepProps = Pick<ComponentProps<typeof LineChart>, "interval" | "pageTarget" | "bucketNote">;

/**
 * The point step of a line chart (portfolio-mobile-redesign.md, Performance): what one point stands for, Daily, Weekly
 * or Monthly. It is offered only where a month holds several statements. Each period has its own step. One picked by hand
 * holds until another period is picked, across pages, so the Portfolio and a fund's page share it (owner, 2026-12-26).
 * `points` is the step in force (undefined when the step is not offered) and `chartProps` is what the line chart needs
 * to draw and page by it.
 */
export function usePointStep(
  dates: readonly IsoDate[],
  range: ChartRange,
): {
  readonly points: Granularity | undefined;
  readonly chartProps: (buckets: ReadonlyMap<number, PointBucket>) => StepProps;
} {
  const [held, setHeld] = useChartChoice<HeldStep>("points", HELD_STEPS, "auto");
  // A step picked in another period is out of force in the same render as the new period, so the line moves once,
  // straight to the period's own step. It is then forgotten, so coming back to that period does not revive it.
  const picked = GRANULARITIES.find((option) => held === `${range} ${option.id}`)?.id;
  const stale = held !== "auto" && picked === undefined;
  useLayoutEffect(() => {
    if (stale) setHeld("auto");
  }, [stale]);
  const points = hasSeveralPerMonth(dates) ? (picked ?? autoGranularity(range)) : undefined;
  return {
    points,
    chartProps: (buckets) => {
      if (points === undefined) return {};
      return {
        interval: {
          value: points,
          options: GRANULARITIES.map((option) => ({
            id: option.id,
            label: option.choice,
            short: option.label.slice(0, 1),
          })),
          onChange: (id: string) => {
            setHeld(`${range} ${id as Granularity}`);
          },
        },
        pageTarget: (time: number, direction: 1 | -1) => pageTarget(time, direction, points),
        ...(points === "day"
          ? {}
          : {
              bucketNote: (time: number, show: (value: number) => string) => {
                const bucket = buckets.get(time);
                if (bucket === undefined) return null;
                const count = countOf(bucket.count, "statement");
                return bucket.count === 1
                  ? `${bucket.label}: ${count}, close ${show(bucket.close)}`
                  : `${bucket.label}: ${count}, lowest ${show(bucket.low)}, highest ${show(bucket.high)}, close ${show(bucket.close)}`;
              },
            }),
      };
    },
  };
}
