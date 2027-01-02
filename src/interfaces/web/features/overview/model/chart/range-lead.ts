import { fromDayNumber, DAY_MILLISECONDS, type IsoDate, utcMidnight } from "../../../../../../core/values/iso-date";
import { type EuroCents, centsToEuros, toEuroCents } from "../../../../../../core/values/money";
import { marketKind } from "../../../../presentation/charts/estimate/market-day";
import type { EstimatedGapPath } from "../../../../presentation/charts/estimate/estimated-gap";
import type { ChartSeries } from "../../../../presentation/charts/line-chart-geometry";
import type { MonthEndValue } from "../reports/month-kind";
import type { LineSource } from "./market-points";

/** The day a chart starts on, where its range begins between two statements: a month's last day, or a published price. */
export interface RangeLead {
  readonly date: IsoDate;
  readonly value: EuroCents | null;
  /**
   * Net invested that day; null where money moved between the two statements, so the day it moved is not known. On a
   * month's last day it is what the month is measured on: money counts at the statement that records it (FD-033).
   */
  readonly invested: EuroCents | null;
}

/** A stretch cut to start on one of its own days. */
function cutTo(path: EstimatedGapPath, day: { readonly time: number; readonly cents: number }): EstimatedGapPath {
  const later = (time: number): boolean => time > day.time;
  const middle =
    path.tail === true || later(path.middle)
      ? {}
      : {
          middle: (day.time + path.end) / 2,
          middleCents: (day.cents + path.beforeCashCents) / 2,
        };
  return {
    ...path,
    start: day.time,
    startCents: day.cents,
    ...(path.tail === true ? { middle: day.time } : middle),
    days: (path.days ?? []).filter(({ time }) => later(time)),
    known: (path.known ?? []).filter(({ time }) => later(time)),
  };
}

/**
 * A chart that starts where its range does. A range that begins between two statements begins on that very day where its
 * value is a month's last, otherwise on the first published price inside it, so the line never reaches back to the
 * statement before.
 */
export function startingAt(
  chart: LineSource,
  from: IsoDate | null,
  monthEnds: ReadonlyMap<number, MonthEndValue> = new Map(),
): LineSource & { readonly lead: RangeLead | null } {
  if (from === null) return { ...chart, lead: null };
  const first = utcMidnight(from);
  const cut = chart.paths.find((path) => path.start < first && path.end >= first);
  // Where a statement is of that day it is the start itself.
  const end = cut === undefined || cut.end === first ? undefined : monthEnds.get(first);
  const day = end === undefined ? cut?.known?.find(({ time }) => time >= first) : { ...end, time: first };
  const paths = chart.paths.flatMap((path) => {
    if (path.start >= first) return [path];
    // A price that is the newest value has nothing after it to draw a stretch to.
    return path === cut && day !== undefined && day.time < path.end ? [cutTo(path, day)] : [];
  });
  const lead =
    day === undefined
      ? null
      : {
          date: fromDayNumber(day.time / DAY_MILLISECONDS) as IsoDate,
          value: toEuroCents(Math.round(day.cents)),
          invested: end?.invested ?? (cut?.heldNetInvestedCents == null ? null : toEuroCents(cut.heldNetInvestedCents)),
        };
  const trimmed = (series: readonly ChartSeries[]): readonly ChartSeries[] =>
    series.map((entry) => {
      const points = entry.points.filter(({ time }) => time >= first);
      if (entry.markers === true || lead === null) return { ...entry, points };
      const value = centsToEuros(entry.id === "value" ? lead.value : lead.invested);
      return value === null
        ? { ...entry, points }
        : {
            ...entry,
            points: [
              {
                time: utcMidnight(lead.date),
                value,
                ...(entry.id === "value" && day !== undefined
                  ? { role: "estimate" as const, detail: marketKind(day) }
                  : {}),
              },
              ...points,
            ],
          };
    });
  const series = trimmed(chart.series);
  return {
    paths,
    series,
    observations: chart.observations === chart.series ? series : trimmed(chart.observations),
    lead,
  };
}
