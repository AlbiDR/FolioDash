import { formatMonthShort, type IsoDate, monthSerial, utcMidnight } from "../../../../../core/values/iso-date";
import { centsToEuros } from "../../../../../core/values/money";
import { modelObservationName } from "./chart/chart-data";
import { type OverviewFund, type OverviewModel, type OverviewMonth, statementLabelsByDate } from "./overview-model";
import type { Bar } from "../../../presentation/charts/monthly-bars";
import type { ChartSeries } from "../../../presentation/charts/line-chart-geometry";
import { estimatedGaps, type EstimatedGapPath } from "../../../presentation/charts/estimate/estimated-gap";
import { type ChartRange, rangeFromDate, rangeStart } from "./chart/chart-range";
import { type Granularity, type PointBucket, pointBuckets, pointIndexes, steppedEndpoints } from "./chart/chart-points";
import { fundColors } from "./fund-colors";
import { memoizeLast } from "../../../shared/memo";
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
    label: "Checkpoint value",
    slot: 2,
    markers: true,
    points: inside.map((marker) => ({
      time: utcMidnight(marker.date),
      value: centsToEuros(marker.cents),
      ...(marker.count > 1 ? { detail: `${String(marker.count)} checkpoints on this date` } : {}),
    })),
  };
}

export type MonthMetric = "gain" | "monthlyGain" | "yearToDateGain" | "yearOverYearGain";

/** One metric of the selected monthly rows in euros. A missing figure stays a gap. */
export function metricSeries(
  months: readonly OverviewMonth[],
  metric: MonthMetric,
): { readonly date: IsoDate; readonly value: number | null }[] {
  return months.map((month) => {
    const cents = month[metric];
    return { date: month.date, value: centsToEuros(cents) };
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
  /** Every link of the line, those between two days running included: `marketChart` takes them out. */
  readonly estimatedIntervals: readonly EstimatedGapPath[];
  /** All recorded portfolio observations, independent of the visible sampling step. */
  readonly estimateObservations: readonly ChartSeries[];
  readonly fundSeries: readonly ChartSeries[];
  readonly bars: readonly Bar[];
  readonly heroTrend: readonly (number | null)[];
  /** What each weekly or monthly point stands for, by its time. Empty when every statement is a point. */
  readonly buckets: ReadonlyMap<number, PointBucket>;
  readonly metricTrends: Readonly<Record<MonthMetric, readonly (number | null)[]>>;
  /** Times of the month rows inside the range, one per value of each metric trend. */
  readonly metricTimes: readonly number[];
  readonly held: readonly OverviewFund[];
  readonly closed: readonly OverviewFund[];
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
  const colors = fundColors(funds);
  const start = rangeStart(dates, range);
  // The statements that stand for a point: each one, or the last of every week or month inside the range.
  const indexes =
    granularity === undefined || granularity === "day"
      ? dates.slice(start).map((_, offset) => start + offset)
      : pointIndexes(dates, start, granularity);
  const timeAt = (index: number): number => {
    const date = dates[index];
    if (date === undefined) throw new Error("A chart point has no statement.");
    return utcMidnight(date);
  };
  const from = rangeFromDate(dates, range);
  // The rows of now: the finished months are the statements' own, and the running one reaches the newest price.
  const current = model.now?.months ?? [];
  const reportingMonths = from === null ? current : current.filter((month) => month.date >= from);
  const labels = statementLabelsByDate(model);
  const nameOf = modelObservationName(model);
  const closes = new Map(months.map((month) => [month.date, month.period]));
  const valuePoint = (index: number) => {
    const date = dates[index];
    const period = date === undefined ? undefined : closes.get(date);
    return {
      time: timeAt(index),
      value: centsToEuros(totals[index]?.value ?? null),
      role: period === undefined ? ("statement" as const) : ("close" as const),
    };
  };
  const investedPoint = (index: number) => ({
    time: timeAt(index),
    value: centsToEuros(totals[index]?.invested ?? null),
  });
  // The lines end where the figures beside them stand: at the newest published price.
  const newestPoint = (fund: OverviewFund, figure: "value" | "netInvested") =>
    model.now === null || model.now.market === null || fund.status === "closed" || fund.latest === null
      ? []
      : [{ time: utcMidnight(model.now.date), value: centsToEuros(fund.latest[figure]) }];
  const metricTrend = (metric: MonthMetric): (number | null)[] =>
    metricSeries(reportingMonths, metric).map((point) => point.value);
  return {
    start,
    shownTimes: indexes.map(timeAt),
    allTimes: dates.map(utcMidnight),
    estimatedIntervals: estimatedGaps(
      steppedEndpoints(
        dates.slice(start).map((date, offset) => ({
          time: utcMidnight(date),
          valueCents: totals[start + offset]?.value ?? null,
          netInvestedCents: totals[start + offset]?.invested ?? null,
          cashUnmoved: totals[start + offset]?.cashUnmoved === true,
        })),
        start,
        indexes,
      ),
      true,
    ),
    estimateObservations: [
      { id: "value", label: "Portfolio value", points: indexes.map(valuePoint) },
      { id: "invested", label: "Net invested", dashed: true, points: indexes.map(investedPoint) },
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
    // Each fund's money invested is drawn beneath its value, in the same color, dotted and faded, and along zero while the
    // fund is sold, as on the fund's own page.
    fundSeries: [
      ...funds.map((fund) => ({
        id: `${fund.isin}-invested`,
        label: `${fund.name}: net invested`,
        fundColor: colors.get(fund.isin),
        muted: true,
        companionOf: fund.isin,
        points: [
          ...indexes.map((index) => ({
            time: timeAt(index),
            value: centsToEuros((fund.plotted?.shownNetInvested ?? fund.netInvested)[index] ?? null),
          })),
          ...newestPoint(fund, "netInvested"),
        ],
      })),
      ...funds.map((fund) => ({
        id: fund.isin,
        label: fund.name,
        fundColor: colors.get(fund.isin),
        // A sold fund is drawn at zero until it is bought again (OverviewFund.plotted).
        points: [
          ...indexes.map((index) => ({
            time: timeAt(index),
            value: centsToEuros((fund.plotted?.values ?? fund.values)[index] ?? null),
          })),
          ...newestPoint(fund, "value"),
        ],
      })),
    ],
    bars: metricSeries(reportingMonths, "monthlyGain").map((entry) => {
      const name = labels.get(entry.date);
      const period = current.find((month) => month.date === entry.date)?.period;
      return {
        key: entry.date,
        label: name?.short ?? formatMonthShort(entry.date),
        detail: name?.detail ?? null,
        name: nameOf(utcMidnight(entry.date)),
        value: entry.value,
        ...(period === undefined ? {} : { month: monthSerial(period) }),
      };
    }),
    heroTrend: indexes.map((index) => centsToEuros(totals[index]?.value ?? null)),
    buckets:
      granularity === "week" || granularity === "month"
        ? new Map(
            pointBuckets(
              dates,
              totals.map((entry) => centsToEuros(entry.value)),
              start,
              granularity,
            ).map((bucket) => [timeAt(bucket.index), bucket] as const),
          )
        : new Map(),
    metricTimes: reportingMonths.map((month) => utcMidnight(month.date)),
    metricTrends: {
      gain: metricTrend("gain"),
      monthlyGain: metricTrend("monthlyGain"),
      yearToDateGain: metricTrend("yearToDateGain"),
      yearOverYearGain: metricTrend("yearOverYearGain"),
    },
    held: funds.filter((fund) => fund.status !== "closed"),
    closed: funds.filter((fund) => fund.status === "closed"),
  };
}

/** The remembered form the screens use. */
export const dashboardFor = memoizeLast(computeDashboard);
