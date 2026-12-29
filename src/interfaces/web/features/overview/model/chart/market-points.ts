import type { MarketDay, MarketLine } from "../../../../../../core/prices/market-days";
import type { EuroCents } from "../../../../../../core/values/money";
import {
  fromDayNumber,
  DAY_MILLISECONDS,
  type IsoDate,
  monthSerial,
  utcMidnight,
} from "../../../../../../core/values/iso-date";
import { type EstimatedGapPath, isNextDay } from "../../../../presentation/charts/estimate/estimated-gap";
import type { ChartSeries } from "../../../../presentation/charts/line-chart-geometry";
import type { OverviewModel } from "../overview-model";
import { type Granularity, bucketOf } from "./chart-points";

const dateOf = (time: number): IsoDate => fromDayNumber(time / DAY_MILLISECONDS) as IsoDate;

/** The month or week a statement stands for: one that closes the month before stands for that month. */
function statedPeriod(model: Pick<OverviewModel, "dates" | "labels">, index: number, step: Granularity): number {
  const date = model.dates[index] as IsoDate;
  return step === "month" && model.labels[index]?.kind === "closes-previous-month"
    ? monthSerial(date) - 1
    : bucketOf(date, step);
}

interface Choice {
  /** The market days that are points. */
  readonly drawn: ReadonlySet<number>;
  /** The statements that are not: another point stands for their month or week. */
  readonly replaced: ReadonlySet<number>;
}

const isWeekend = (time: number): boolean => [0, 6].includes(new Date(time).getUTCDay());

/**
 * The point of every month or week (owner, 2026-12-29): its last trading day, so the points stand evenly, where the prices
 * are proven: every fund held has its price that day, and its shares are the same at every statement around it. Elsewhere
 * its last statement is the point, or its last price where it has no statement. The latest statement always stays, because
 * it is the figure above the chart, and so does the newest price.
 */
function choosePoints(
  model: Pick<OverviewModel, "dates" | "labels">,
  line: MarketLine,
  paths: readonly EstimatedGapPath[],
  step: Granularity,
): Choice {
  const drawn = new Set<number>();
  const replaced = new Set<number>();
  const times = model.dates.map(utcMidnight);
  const timeAt = (index: number): number => times[index] as number;
  const lastDays = new Map<number, MarketDay>();
  for (const { days } of line.stretches) for (const day of days) lastDays.set(bucketOf(dateOf(day.time), step), day);
  const stated = new Map<number, number[]>();
  times.forEach((_, index) => {
    const period = statedPeriod(model, index, step);
    stated.set(period, [...(stated.get(period) ?? []), index]);
  });
  const starts = new Set(paths.map(({ start }) => start));
  const ends = new Set(paths.map(({ end }) => end));
  // Only a statement with the line running through it can give way: not the first one shown, nor one beside a gap.
  const canGiveWay = (index: number): boolean => starts.has(timeAt(index)) && ends.has(timeAt(index));
  const standsFor = (day: MarketDay, period: number, own: readonly number[]): boolean => {
    if (day.priced !== day.held || own.includes(times.length - 1) || !own.every(canGiveWay)) return false;
    // A statement made on a later trading day of the same period knows more than that day.
    const later = (index: number): boolean =>
      timeAt(index) > day.time && !isWeekend(timeAt(index)) && bucketOf(dateOf(timeAt(index)), step) === period;
    if (own.some(later)) return false;
    const before = times.findLastIndex((time) => time < day.time);
    const first = Math.max(0, Math.min(before, ...own.map((index) => index - 1)));
    const last = Math.max(before + 1, ...own);
    return line.sharesKept.slice(first + 1, last + 1).every(Boolean);
  };
  for (const [period, own] of stated) {
    const day = lastDays.get(period);
    const stands = day !== undefined && standsFor(day, period, own);
    if (stands) drawn.add(day.time);
    for (const index of stands ? own : own.slice(0, -1)) if (canGiveWay(index)) replaced.add(timeAt(index));
  }
  for (const [period, day] of lastDays) if (!stated.has(period)) drawn.add(day.time);
  const newest = line.stretches.at(-1);
  if (newest?.end === null) drawn.add((newest.days.at(-1) as MarketDay).time);
  return { drawn, replaced };
}

/** Two stretches as one, over a statement that is not a point. Money it records counts at the end, with the rest (FD-033). */
function joined(open: EstimatedGapPath, next: EstimatedGapPath): EstimatedGapPath {
  const at: MarketDay = { time: next.start, cents: next.startCents, priced: 1, held: 1, real: 1 };
  const beforeCashCents = next.beforeCashCents - (open.endCents - open.beforeCashCents);
  return {
    ...next,
    start: open.start,
    startCents: open.startCents,
    middle: (open.start + next.end) / 2,
    middleCents: (open.startCents + beforeCashCents) / 2,
    beforeCashCents,
    heldNetInvestedCents:
      open.heldNetInvestedCents === next.heldNetInvestedCents ? (next.heldNetInvestedCents ?? null) : null,
    days: [...(open.days ?? []), ...(next.days ?? [])],
    known: [...(open.known ?? []), at, ...(next.known ?? [])],
    replaced: [...(open.replaced ?? []), next.start],
  };
}

/**
 * The estimated stretches of a line with the days of its published prices in them, and the days since the last statement
 * after them. `paths` has the link between two days running too, so such statements can give way like any other. Daily draws every one; Weekly and Monthly draw one point for each period (`choosePoints`).
 */
function withMarketDays(
  model: Pick<OverviewModel, "dates" | "labels">,
  paths: readonly EstimatedGapPath[],
  line: MarketLine | undefined,
  step: Granularity,
  /** Net invested after the last statement, which stays as it was. Null where the line has none, such as a price. */
  invested: EuroCents | null,
): readonly EstimatedGapPath[] {
  if (line === undefined) return paths;
  const byStart = new Map(line.stretches.map((stretch) => [stretch.start, stretch]));
  const filled = paths.map((path): EstimatedGapPath => {
    const days = byStart.get(path.start)?.days ?? [];
    return { ...path, days, known: days };
  });
  const lastDate = model.dates.at(-1);
  const last = lastDate === undefined ? undefined : byStart.get(utcMidnight(lastDate));
  const end = last?.days.at(-1);
  if (last !== undefined && end !== undefined && filled.at(-1)?.end === last.start) {
    const cents = end.cents;
    filled.push({
      start: last.start,
      middle: last.start,
      end: end.time,
      startCents: filled.at(-1)?.endCents ?? cents,
      middleCents: cents,
      beforeCashCents: cents,
      endCents: cents,
      heldNetInvestedCents: invested,
      days: last.days,
      known: last.days,
      tail: true,
    });
  }
  if (step === "day") return filled;
  const { drawn, replaced } = choosePoints(model, line, paths, step);
  const chosen: EstimatedGapPath[] = [];
  for (const path of filled) {
    const next = { ...path, days: (path.days ?? []).filter(({ time }) => drawn.has(time)) };
    const open = chosen.at(-1);
    if (open !== undefined && open.end === next.start && replaced.has(next.start))
      chosen[chosen.length - 1] = joined(open, next);
    else chosen.push(next);
  }
  return chosen;
}

/**
 * The stretches with a day to stop at for every month or week that has no price and no statement: its last weekday, read
 * on the line as an estimate (owner, 2026-12-29). It is never a point the line is drawn through.
 */
function withEstimates(
  model: Pick<OverviewModel, "dates" | "labels">,
  paths: readonly EstimatedGapPath[],
  step: Granularity,
): readonly EstimatedGapPath[] {
  const replaced = new Set(paths.flatMap((path) => path.replaced ?? []));
  const covered = new Set(
    model.dates.flatMap((date, index) => (replaced.has(utcMidnight(date)) ? [] : [statedPeriod(model, index, step)])),
  );
  for (const { days } of paths) for (const { time } of days ?? []) covered.add(bucketOf(dateOf(time), step));
  return paths.map((path) => {
    const stops = new Map<number, number>();
    for (let time = path.start + DAY_MILLISECONDS; time < path.end; time += DAY_MILLISECONDS) {
      const period = bucketOf(dateOf(time), step);
      if (!isWeekend(time) && !covered.has(period)) stops.set(period, time);
    }
    return stops.size === 0 ? path : { ...path, estimates: [...stops.values()] };
  });
}

/** A chart's value line with its published prices: the stretches to fill, and the recorded points that stay. */
export function marketChart(
  model: Pick<OverviewModel, "dates" | "labels">,
  chart: {
    readonly paths: readonly EstimatedGapPath[];
    readonly series: readonly ChartSeries[];
    readonly observations: readonly ChartSeries[];
  },
  line: MarketLine | undefined,
  step: Granularity,
  invested: EuroCents | null,
) {
  // Two days running have nothing between them to fill, so a link that still joins only those is no stretch.
  const drawn = withMarketDays(model, chart.paths, line, step, invested).filter(
    ({ start, end, tail }) => tail === true || !isNextDay(start, end),
  );
  const paths = line === undefined || step === "day" ? drawn : withEstimates(model, drawn, step);
  const series = withoutReplaced(chart.series, paths);
  return {
    paths,
    series,
    observations: chart.observations === chart.series ? series : withoutReplaced(chart.observations, paths),
  };
}

/** The recorded points without the statements another point stands for. Checkpoints are observations of their own. */
export function withoutReplaced(
  series: readonly ChartSeries[],
  paths: readonly EstimatedGapPath[],
): readonly ChartSeries[] {
  const gone = new Set(paths.flatMap(({ replaced }) => replaced ?? []));
  if (gone.size === 0) return series;
  return series.map((entry) =>
    entry.markers === true ? entry : { ...entry, points: entry.points.filter(({ time }) => !gone.has(time)) },
  );
}
