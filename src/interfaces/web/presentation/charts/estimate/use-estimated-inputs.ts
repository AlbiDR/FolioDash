import { useMemo, useState } from "preact/hooks";
import type { ChartSeries } from "../line-chart-geometry";
import type { EstimatedGapPath } from "./estimated-gap";
import { estimateExtents } from "./estimated-gap-layer";
import { formatDateLong, parseIsoDate } from "../../../../../core/values/iso-date";

/** Names an inspected date between statements with the shared date format; it is not an observation. */
export function estimatedDateLabel(time: number): string {
  const date = parseIsoDate(new Date(time).toISOString().slice(0, 10));
  return date === null ? "" : formatDateLong(date);
}

/** Prepare axes and inspection dates without expanding a gap into daily points. */
export function useEstimatedInputs(
  series: readonly ChartSeries[],
  paths: readonly EstimatedGapPath[] | undefined,
  observations: readonly ChartSeries[] | undefined,
) {
  const [checked, setChecked] = useState(false);
  const enabled = checked && paths !== undefined && observations !== undefined;
  const chartSeries = useMemo(
    () => (enabled ? [...series, estimateExtents(paths, observations)] : series),
    [enabled, series, paths, observations],
  );
  const times = useMemo(
    () =>
      [
        ...new Set(
          [...series, ...(enabled ? observations : [])].flatMap((entry) => entry.points.map((point) => point.time)),
        ),
      ].sort((left, right) => left - right),
    [series, observations, enabled],
  );
  return { checked, setChecked, enabled, chartSeries, times };
}
