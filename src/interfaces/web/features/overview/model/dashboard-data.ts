import type { WholeLines } from "./chart/step-points";
import type { LineSource } from "./chart/market-points";
import { formatMonthShort, type IsoDate, monthSerial, utcMidnight } from "../../../../../core/values/iso-date";
import { centsToEuros } from "../../../../../core/values/money";
import { modelObservationName } from "./chart/chart-data";
import { type OverviewFund, type OverviewModel, type OverviewMonth, statementLabelsByDate } from "./overview-model";
import type { Bar } from "../../../presentation/charts/monthly-bars";
import type { ChartSeries } from "../../../presentation/charts/line-chart-geometry";
import { estimatedGaps, type EstimatedGapPath } from "../../../presentation/charts/estimate/estimated-gap";
import { type ChartRange, isWeeks, pricedTo, type RangeWindow, rangeWindow } from "./chart/chart-range";
import { fundPoints, idleRuns } from "./chart/fund-lines";
import type { Granularity } from "./chart/chart-points";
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
  readonly window: RangeWindow;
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
  readonly bars: readonly Bar[];
  readonly heroTrend: readonly (number | null)[];
  readonly metricTrends: Readonly<Record<MonthMetric, readonly (number | null)[]>>;
  /** Times of the month rows inside the range, one per value of each metric trend. */
  readonly metricTimes: readonly number[];
  readonly held: readonly OverviewFund[];
  readonly closed: readonly OverviewFund[];
}

/** The portfolio's value and net invested from a statement on, as recorded, with every link between two statements. */
export function portfolioLine(model: Pick<OverviewModel, "dates" | "totals" | "months">, start: number): LineSource {
  const closes = new Set(model.months.map((month) => month.date));
  const shown = model.dates.slice(start).map((date, offset) => {
    const { value = null, invested = null, cashUnmoved } = model.totals[start + offset] ?? {};
    return { date, time: utcMidnight(date), value, invested, cashUnmoved: cashUnmoved === true };
  });
  const series: ChartSeries[] = [
    {
      id: "value",
      label: "Portfolio value",
      points: shown.map(({ date, time, value }) => ({
        time,
        value: centsToEuros(value),
        role: closes.has(date) ? "close" : "statement",
      })),
    },
    {
      id: "invested",
      label: "Net invested",
      dashed: true,
      points: shown.map(({ time, invested }) => ({ time, value: centsToEuros(invested) })),
    },
  ];
  const paths = estimatedGaps(
    shown.map(({ time, value, invested, cashUnmoved }) => ({
      time,
      valueCents: value,
      netInvestedCents: invested,
      cashUnmoved,
    })),
    true,
  );
  return { paths, series, observations: series };
}

/** The ranges with too few months to compare. */
const MONTHS_NEED: ReadonlySet<ChartRange> = new Set(["1W", "2W", "1M", "3M"]);

/**
 * Everything the dashboard draws, derived once from the model and the chosen
 * range. It is a pure function of those two inputs, so it is remembered and only
 * redone when one of them changes.
 */
export function computeDashboard(
  model: OverviewModel,
  range: ChartRange,
  markers: readonly CheckpointMarker[] = NO_MARKERS,
): Dashboard {
  const { dates, funds, totals } = model;
  const priced = pricedTo(model);
  const window = rangeWindow(dates, range, priced);
  const { from, start } = window;
  const indexes = dates.slice(start).map((_, offset) => start + offset);
  const timeAt = (index: number): number => {
    const date = dates[index];
    if (date === undefined) throw new Error("A chart point has no statement.");
    return utcMidnight(date);
  };
  // The rows of now: the finished months are the statements' own, and the running one reaches the newest price.
  const current = model.now?.months ?? [];
  // A few bars say nothing about the months, so a shorter range keeps the last six. A month's gain is made after the
  // closing the range starts on.
  const barsFrom = MONTHS_NEED.has(range) ? rangeWindow(dates, "6M", priced).from : from;
  const reportingMonths = barsFrom === null ? current : current.filter((month) => month.date > barsFrom);
  const labels = statementLabelsByDate(model);
  const nameOf = modelObservationName(model);
  const line = portfolioLine(model, start);
  const metricTrend = (metric: MonthMetric): (number | null)[] =>
    metricSeries(reportingMonths, metric).map((point) => point.value);
  return {
    window,
    shownTimes: indexes.map(timeAt),
    allTimes: dates.map(utcMidnight),
    estimatedIntervals: line.paths,
    estimateObservations: line.observations,
    totalSeries: [
      ...line.series,
      ...(() => {
        const extra = checkpointSeries(markers, indexes.length === 0 ? undefined : from);
        return extra === null ? [] : [extra];
      })(),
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

/**
 * The lines of Value of each fund. They are worked out when that chart is drawn, so a page change that leaves the chart
 * for later does not wait for them. Each fund's money invested is drawn beneath its value, in the same color, dotted and
 * faded, and along zero while the fund is sold, as on the fund's own page.
 */
export function computeFundSeries(
  model: OverviewModel,
  range: ChartRange,
  /** What one point stands for; Performance steps its own line (`chartLine`). */
  step: Granularity,
  whole?: WholeLines,
): readonly ChartSeries[] {
  const { dates, funds } = model;
  const colors = fundColors(funds);
  const window = rangeWindow(dates, range, pricedTo(model));
  const lines = funds.map((fund) => ({
    fund,
    points: fundPoints(model, fund, window, step, isWeeks(range), whole?.get(fund.isin)?.daily),
  }));
  return [
    ...lines.map(({ fund, points }) => ({
      id: `${fund.isin}-invested`,
      label: `${fund.name}: net invested`,
      fundColor: colors.get(fund.isin),
      muted: true,
      companionOf: fund.isin,
      points: points.invested,
    })),
    ...lines.map(({ fund, points }) => ({
      id: fund.isin,
      label: fund.name,
      fundColor: colors.get(fund.isin),
      // A sold fund is drawn at zero until it is bought again (OverviewFund.plotted), with no dot on the way.
      idle: idleRuns(dates, fund.plotted?.idle ?? []),
      points: points.value,
    })),
  ];
}

/** The remembered form the screens use. */
export const fundSeriesFor = memoizeLast(computeFundSeries);
