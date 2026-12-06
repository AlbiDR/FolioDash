import { type IsoDate, formatMonthShort } from "../../../../../core/values/iso-date";
import type { EuroCents } from "../../../../../core/values/money";
import { euros, observationName, utcTime } from "./chart/chart-data";
import { type OverviewFund, type OverviewModel, type OverviewMonth, statementLabelsByDate } from "./overview-model";
import type { Bar } from "../../../presentation/charts/monthly-bars";
import type { ChartSeries } from "../../../presentation/charts/line-chart-geometry";
import { estimatedGaps, type EstimatedGapPath } from "../../../presentation/charts/estimate/estimated-gap";
import { type ChartRange, rangeFromDate, rangeStart } from "./chart/chart-range";
import { type Granularity, type PointBucket, pointBuckets, pointIndexes } from "./chart/chart-points";
import { memoizeLast } from "../../../shared/ui/memo";
import type { CheckpointMarker } from "../../../../../core/portfolio/checkpoints";

export const NO_MARKERS: readonly CheckpointMarker[] = [];

/** The value-only observations to draw within the shown period. They are never part of the statements' figures. */
export function checkpointSeries(
  markers: readonly CheckpointMarker[],
  from: IsoDate | null | undefined,
): ChartSeries | null {
  // Undefined means there is nothing to compare with (no statement); null means the period has no start.
  if (from === undefined) return null;
  const inside = markers.filter((marker) => from === null || marker.date >= from);
  if (inside.length === 0) return null;
  return {
    id: "checkpoints",
    label: "Checkpoint (value only)",
    slot: 2,
    markers: true,
    points: inside.map((marker) => ({
      time: utcTime(marker.date),
      value: marker.cents / 100,
      ...(marker.count > 1 ? { detail: `${String(marker.count)} checkpoints on this date` } : {}),
    })),
  };
}

export interface AllocationSlice {
  readonly isin: string;
  readonly name: string;
  readonly value: EuroCents;
  /** Share of the active funds' value, 0 to 1. */
  readonly share: number;
}

/** The funds still held, largest first, with their share of what is held. Closed funds hold nothing and are left out. */
export function allocation(model: OverviewModel): AllocationSlice[] {
  const held = model.funds.flatMap((fund) =>
    fund.status === "closed" || fund.latest === null || fund.latest.value <= 0
      ? []
      : [{ isin: fund.isin, name: fund.name, value: fund.latest.value }],
  );
  const total = held.reduce((sum, fund) => sum + fund.value, 0);
  if (total <= 0) return [];
  return held.map((fund) => ({ ...fund, share: fund.value / total })).sort((left, right) => right.value - left.value);
}

export interface RankedFund {
  readonly isin: string;
  readonly name: string;
  /** Gain as a share of net invested, for example 0.135 for +13,5 %. */
  readonly percent: number;
  readonly closed: boolean;
}

/** Funds by gain percentage, best first. A fund whose percentage cannot be calculated is left out, never shown as zero. */
export function fundRanking(model: OverviewModel): RankedFund[] {
  return model.funds
    .flatMap((fund) =>
      fund.latest === null || fund.latest.gainPercent === null
        ? []
        : [{ isin: fund.isin, name: fund.name, percent: fund.latest.gainPercent, closed: fund.status === "closed" }],
    )
    .sort((left, right) => right.percent - left.percent);
}

export type MonthMetric = "gain" | "monthlyGain" | "yearToDateGain" | "yearOverYearGain";

/** One metric of the selected monthly rows in euros. A missing figure stays a gap. */
export function metricSeries(
  months: readonly OverviewMonth[],
  metric: MonthMetric,
): { readonly date: IsoDate; readonly value: number | null }[] {
  return months.map((month) => {
    const cents = month[metric];
    return { date: month.date, value: cents === null ? null : cents / 100 };
  });
}

export interface Dashboard {
  readonly start: number;
  /** Times of the statements inside the range, for trends drawn over the range. */
  readonly shownTimes: readonly number[];
  /** Times of every statement, for trends drawn over the whole history. */
  readonly allTimes: readonly number[];
  readonly totalSeries: readonly ChartSeries[];
  /** Visual-only candidate intervals, built from every recorded statement rather than sampled chart points. */
  readonly estimatedIntervals: readonly EstimatedGapPath[];
  /** All recorded portfolio observations, independent of the visible sampling step. */
  readonly estimateObservations: readonly ChartSeries[];
  readonly fundSeries: readonly ChartSeries[];
  readonly slices: readonly AllocationSlice[];
  readonly ranking: readonly RankedFund[];
  readonly bars: readonly Bar[];
  readonly heroTrend: readonly (number | null)[];
  /** What each weekly or monthly point stands for, by its time. Empty when every statement is a point. */
  readonly buckets: ReadonlyMap<number, PointBucket>;
  readonly metricTrends: Readonly<Record<MonthMetric, readonly (number | null)[]>>;
  /** Times of the month rows inside the range, one per value of each metric trend. */
  readonly metricTimes: readonly number[];
  readonly held: readonly OverviewFund[];
  readonly closed: readonly OverviewFund[];
  /** Each fund's value over the whole history in euros, for the small trend in its row. */
  readonly holdingTrends: Readonly<Record<string, readonly (number | null)[]>>;
}

/**
 * Everything the dashboard draws, derived once from the model and the chosen
 * range. It is a pure function of those two inputs, so it is remembered and only
 * redone when one of them changes.
 */
export function computeDashboard(
  model: OverviewModel,
  range: ChartRange,
  markers: readonly CheckpointMarker[] = NO_MARKERS,
  /** Absent means every statement is a point, exactly as for a history with one statement a month. */
  granularity?: Granularity,
): Dashboard {
  const { dates, funds, totals, months } = model;
  const start = rangeStart(dates, range);
  // The statements that stand for a point: each one, or the last of every week or month inside the range.
  const indexes =
    granularity === undefined || granularity === "day"
      ? dates.slice(start).map((_, offset) => start + offset)
      : pointIndexes(dates, start, granularity);
  const timeAt = (index: number): number => {
    const date = dates[index];
    if (date === undefined) throw new Error("A chart point has no statement.");
    return utcTime(date);
  };
  const from = rangeFromDate(dates, range);
  const reportingMonths = from === null ? months : months.filter((month) => month.date >= from);
  const labels = statementLabelsByDate(model);
  const nameOf = observationName(model.dates, model.labels);
  const closes = new Map(months.map((month) => [month.date, month.period]));
  const valuePoint = (index: number) => {
    const date = dates[index];
    const period = date === undefined ? undefined : closes.get(date);
    return {
      time: timeAt(index),
      value: euros(totals[index]?.value ?? null),
      role: period === undefined ? ("statement" as const) : ("close" as const),
    };
  };
  const investedPoint = (index: number) => ({ time: timeAt(index), value: euros(totals[index]?.invested ?? null) });
  const allIndexes = dates.slice(start).map((_, offset) => start + offset);
  const metricTrend = (metric: MonthMetric): (number | null)[] =>
    metricSeries(reportingMonths, metric).map((point) => point.value);
  return {
    start,
    shownTimes: indexes.map(timeAt),
    allTimes: dates.map(utcTime),
    estimatedIntervals: estimatedGaps(
      dates.slice(start).map((date, offset) => ({
        time: utcTime(date),
        valueCents: totals[start + offset]?.value ?? null,
        netInvestedCents: totals[start + offset]?.invested ?? null,
      })),
    ),
    estimateObservations: [
      { id: "value", label: "Portfolio value", points: allIndexes.map(valuePoint) },
      { id: "invested", label: "Net invested", dashed: true, points: allIndexes.map(investedPoint) },
    ],
    totalSeries: [
      {
        id: "value",
        label: "Portfolio value",
        points: indexes.map(valuePoint),
      },
      {
        id: "invested",
        label: "Net invested",
        dashed: true,
        points: indexes.map(investedPoint),
      },
      ...(() => {
        const extra = checkpointSeries(markers, indexes.length === 0 ? undefined : from);
        return extra === null ? [] : [extra];
      })(),
    ],
    // Each fund's money invested is drawn beneath its value, in the same colour, dotted and faded.
    fundSeries: [
      ...funds.map((fund, slot) => ({
        id: `${fund.isin}-invested`,
        label: `${fund.name}: net invested`,
        slot,
        muted: true,
        points: indexes.map((index) => ({ time: timeAt(index), value: euros(fund.netInvested[index] ?? null) })),
      })),
      ...funds.map((fund, slot) => ({
        id: fund.isin,
        label: fund.name,
        slot,
        points: indexes.map((index) => ({ time: timeAt(index), value: euros(fund.values[index] ?? null) })),
      })),
    ],
    slices: allocation(model),
    ranking: fundRanking(model),
    bars: metricSeries(reportingMonths, "monthlyGain").map((entry) => {
      const name = labels.get(entry.date);
      return {
        key: entry.date,
        label: name?.short ?? formatMonthShort(entry.date),
        detail: name?.detail ?? null,
        name: nameOf(utcTime(entry.date)),
        value: entry.value,
      };
    }),
    heroTrend: indexes.map((index) => euros(totals[index]?.value ?? null)),
    buckets:
      granularity === "week" || granularity === "month"
        ? new Map(
            pointBuckets(
              dates,
              totals.map((entry) => euros(entry.value)),
              start,
              granularity,
            ).map((bucket) => [timeAt(bucket.index), bucket] as const),
          )
        : new Map(),
    metricTimes: reportingMonths.map((month) => utcTime(month.date)),
    metricTrends: {
      gain: metricTrend("gain"),
      monthlyGain: metricTrend("monthlyGain"),
      yearToDateGain: metricTrend("yearToDateGain"),
      yearOverYearGain: metricTrend("yearOverYearGain"),
    },
    held: funds.filter((fund) => fund.status !== "closed"),
    closed: funds.filter((fund) => fund.status === "closed"),
    holdingTrends: Object.fromEntries(funds.map((fund) => [fund.isin, fund.values.map((value) => euros(value))])),
  };
}

/** The remembered form the screens use. */
export const dashboardFor = memoizeLast(computeDashboard);
