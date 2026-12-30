import { useMemo } from "preact/hooks";
import type { ChartSeries } from "../line-chart-geometry";
import type { PickedLines } from "../inspection/use-picked-lines";
import type { EstimatedGapPath } from "./estimated-gap";
import { estimateExtents } from "./estimated-gap-layer";

const VALUE: PickedLines = new Set(["value"]);
const FITTED: PickedLines = new Set(["value", "estimated-extents"]);

/**
 * A chart seen from close up (`LineChart.closeUp`): the value axis fits the value line alone, so a small move fills the
 * plot, and the dashed net invested, far below it, is not drawn. Its figure stays. Picking that line brings it and the
 * whole scale back.
 */
export function useCloseUp(
  chart: {
    readonly closeUp?: boolean | undefined;
    readonly estimatedIntervals?: readonly EstimatedGapPath[] | undefined;
    readonly estimateObservations?: readonly ChartSeries[] | undefined;
  },
  series: readonly ChartSeries[],
  picked: PickedLines,
  pickedFit: PickedLines | undefined,
): {
  readonly chartSeries: readonly ChartSeries[];
  /** The lines the value axis fits; undefined for all of them. */
  readonly fit: PickedLines | undefined;
  /** The only lines drawn, or undefined when all are. */
  readonly drawnOnly: PickedLines | undefined;
} {
  const near = chart.closeUp === true && [...picked].every((id) => VALUE.has(id));
  const { estimatedIntervals: paths, estimateObservations: observations } = chart;
  const chartSeries = useMemo(
    () =>
      near && paths !== undefined && observations !== undefined
        ? series.map((entry) =>
            entry.id === "estimated-extents"
              ? estimateExtents(
                  paths,
                  observations.filter(({ id }) => VALUE.has(id)),
                )
              : entry,
          )
        : series,
    [near, series, paths, observations],
  );
  return {
    chartSeries,
    fit: pickedFit ?? (near ? FITTED : undefined),
    drawnOnly: near ? VALUE : undefined,
  };
}
