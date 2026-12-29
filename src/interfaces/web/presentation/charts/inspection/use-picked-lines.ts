import { useEffect, useMemo, useState } from "preact/hooks";
import type { ChartSeries } from "../line-chart-geometry";

/** The lines of a chart picked to stand out together, by id; empty while none is, when all lines are drawn alike. */
export type PickedLines = ReadonlySet<string>;

/**
 * The picked lines of one chart. Any number can be picked; one the chart no longer has is let go. A chart that `fits` its
 * axis to them gets the lines to fit too, so the others, no longer drawn, cannot flatten them.
 */
export function usePickedLines(
  series: readonly ChartSeries[],
  fits = false,
): {
  readonly picked: PickedLines;
  readonly pick: (id: string, on: boolean) => void;
  readonly clear: () => void;
  readonly fit: PickedLines | undefined;
} {
  const [chosen, setChosen] = useState<readonly string[]>([]);
  const ids = series.map((entry) => entry.id).join("\n");
  const picked = useMemo(() => {
    const present = ids.split("\n");
    return new Set(chosen.filter((id) => present.includes(id)));
  }, [chosen, ids]);
  const fit = useMemo(() => (fits ? linesToFit(series, picked) : undefined), [fits, series, picked]);
  useEffect(() => {
    if (picked.size < chosen.length) setChosen([...picked]);
  }, [picked, chosen]);
  return {
    picked,
    fit,
    pick: (id, on) => {
      setChosen((current) => [...current.filter((other) => other !== id), ...(on ? [id] : [])]);
    },
    clear: () => {
      setChosen([]);
    },
  };
}

/**
 * What the value axis fits while lines are picked: the picked lines and their companions, as on a page of their own.
 * Undefined while none is picked, and while they have nothing but zero to show (funds sold before the period), which
 * gives no scale: the axis is then the whole chart's.
 */
export function linesToFit(series: readonly ChartSeries[], picked: PickedLines): PickedLines | undefined {
  const standing = series.filter((entry) => picked.has(entry.companionOf ?? entry.id));
  const scaled = standing.some((entry) => entry.points.some(({ value }) => value !== null && value !== 0));
  return scaled ? new Set(standing.map((entry) => entry.id)) : undefined;
}
