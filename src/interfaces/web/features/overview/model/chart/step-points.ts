import {
  type ChartCurves,
  type DailyCurve,
  curveValue,
  dailyCurve,
} from "../../../../presentation/charts/curve/daily-curve";
import type { MarketLine } from "../../../../../../core/prices/market-days";
import {
  DAY_MILLISECONDS,
  dayNumber,
  fromDayNumber,
  type IsoDate,
  monthSerial,
  monthStart,
} from "../../../../../../core/values/iso-date";
import { type EuroCents, centsToEuros } from "../../../../../../core/values/money";
import { type EstimatedGapPath, isNextDay } from "../../../../presentation/charts/estimate/estimated-gap";
import { filledReader } from "../../../../presentation/charts/estimate/estimated-gap-layer";
import { ESTIMATED, marketKind } from "../../../../presentation/charts/estimate/market-day";
import type { ChartPoint } from "../../../../presentation/charts/line-chart-geometry";
import type { OverviewModel } from "../overview-model";
import type { Granularity } from "./chart-points";
import { type LineSource, marketChart } from "./market-points";
import { type RangeLead, startingAt } from "./range-lead";

const dateOf = (time: number): IsoDate => fromDayNumber(time / DAY_MILLISECONDS) as IsoDate;

/** The last calendar day of the week or month of a day. */
function periodEnd(time: number, step: "week" | "month"): number {
  const date = dateOf(time);
  if (step === "month") return (dayNumber(monthStart(monthSerial(date) + 1) as IsoDate) - 1) * DAY_MILLISECONDS;
  return time + ((7 - new Date(time).getUTCDay()) % 7) * DAY_MILLISECONDS;
}

/**
 * The exact dates a step stands for between two days: the last weekday of every week or month, because nothing is priced
 * on a weekend (owner, 2026-12-30). A statement of that weekend holds the same prices, so it is the point itself.
 */
export function stepDates(
  first: number,
  last: number,
  step: "week" | "month",
  statements: readonly number[],
): readonly number[] {
  const dates: number[] = [];
  for (let end = periodEnd(first, step); ; end = periodEnd(end + DAY_MILLISECONDS, step)) {
    const weekday = end - ([2, 0, 0, 0, 0, 0, 1][new Date(end).getUTCDay()] as number) * DAY_MILLISECONDS;
    if (weekday >= last) return dates;
    const date = statements.findLast((time) => time >= weekday && time <= end) ?? weekday;
    // The first and the newest value are points of their own, also on such a weekend.
    if (weekday > first && end < last) dates.push(date);
  }
}

/** A stretch of the line with nothing missing in it: its recorded points, and the paths between and after them. */
interface Run {
  readonly points: ChartPoint[];
  readonly paths: EstimatedGapPath[];
}

function runsOf(points: readonly ChartPoint[], paths: readonly EstimatedGapPath[]): readonly Run[] {
  const byStart = new Map(paths.map((path) => [path.start, path]));
  const runs: Run[] = [];
  let before: number | null = null;
  for (const point of points) {
    if (point.value === null) {
      before = null;
      continue;
    }
    const path = before === null ? undefined : byStart.get(before);
    const joined = point.breakBefore !== true && before !== null;
    const run = joined && (path?.end === point.time || isNextDay(before ?? 0, point.time)) ? runs.at(-1) : undefined;
    if (run === undefined) runs.push({ points: [point], paths: [] });
    else {
      run.points.push(point);
      if (path?.end === point.time) run.paths.push(path);
    }
    before = point.time;
  }
  const tail = paths.at(-1);
  if (tail?.tail === true && tail.start === before) runs.at(-1)?.paths.push(tail);
  return runs;
}

interface StepPoint extends ChartPoint {
  /** How much of its value is factual, from 0 to 1. */
  readonly factual: number;
}

/** The points of a run: its first and its last value, and one on every date of the step between them. */
function pointsOf(run: Run, step: "week" | "month", read: (time: number) => number | null): readonly StepPoint[] {
  const recorded = new Map(run.points.map((point) => [point.time, point]));
  const known = new Map(run.paths.flatMap((path) => path.days ?? []).map((day) => [day.time, day]));
  const first = (run.points[0] as ChartPoint).time;
  const last = run.paths.at(-1)?.end ?? (run.points.at(-1) as ChartPoint).time;
  const ends = first === last ? [first] : [first, last];
  const times = [...new Set([...ends, ...stepDates(first, last, step, [...recorded.keys()])])].sort((a, b) => a - b);
  return times.flatMap((time): StepPoint[] => {
    const point = recorded.get(time);
    if (point !== undefined) return [{ ...point, factual: 1 }];
    const day = known.get(time);
    if (day !== undefined)
      return [
        {
          time,
          value: centsToEuros(day.cents),
          role: "estimate",
          detail: marketKind(day),
          factual: day.priced / day.held,
        },
      ];
    const value = read(time);
    return value === null ? [] : [{ time, value, role: "estimate", detail: ESTIMATED, factual: 0 }];
  });
}

/** The line from one point of a step to the next. Money that moved on the way counts at its end (FD-033). */
function pathTo(from: StepPoint, to: StepPoint, run: Run): EstimatedGapPath {
  const within = run.paths.filter((path) => path.end > from.time && path.start < to.time);
  // Money counts at the statement that records it, so a statement after this point has not moved any yet.
  const moved = within
    .filter((path) => path.end <= to.time)
    .reduce((sum, path) => sum + path.endCents - path.beforeCashCents, 0);
  const held = new Set(within.map((path) => path.heldNetInvestedCents ?? null));
  const startCents = (from.value ?? 0) * 100;
  const endCents = (to.value ?? 0) * 100;
  const beforeCashCents = Math.max(0, endCents - moved);
  const inside = (time: number): boolean => time > from.time && time < to.time;
  const statements = run.points.filter(({ time }) => inside(time)).map(({ time }) => ({ time, priced: 1, held: 1 }));
  const days = within.flatMap((path) => path.days ?? []).filter(({ time }) => inside(time));
  return {
    start: from.time,
    middle: (from.time + to.time) / 2,
    end: to.time,
    startCents,
    middleCents: (startCents + beforeCashCents) / 2,
    beforeCashCents,
    endCents,
    heldNetInvestedCents: held.size === 1 ? ([...held][0] ?? null) : null,
    known: [...days, ...statements.map((day) => ({ ...day, cents: 0 }))].sort((a, b) => a.time - b.time),
    stepped: true,
    ...(to.factual < 1 ? { endFactual: to.factual } : {}),
  };
}

/** The stretches with something to fill: two days running have nothing between them, so a link that joins only those is none. */
function withoutNextDays(paths: readonly EstimatedGapPath[]): readonly EstimatedGapPath[] {
  return paths.filter(({ start, end, tail }) => tail === true || !isNextDay(start, end));
}

/** A chart's value lines day by day over their whole history, which every range and step is a view of. */
export function chartCurves(
  model: Pick<OverviewModel, "dates">,
  lines: readonly {
    readonly id: string;
    /** The line from the first statement on. */
    readonly line: LineSource;
    readonly prices: Prices;
  }[],
): ChartCurves {
  return new Map(
    lines.flatMap(({ id, line, prices }): [string, DailyCurve][] => {
      const { paths, observations } = stepPoints(marketChart(model, line, prices.line, prices.invested), "day");
      const curve = dailyCurve(paths, observations);
      return curve === null ? [] : [[id, curve]];
    }),
  );
}

/**
 * The points of a weekly or monthly step (owner, 2026-12-30): the value on the last weekday of each week or month, from
 * the first value of the range to the newest. A statement is a point where it falls on such a date. A date with neither
 * a statement nor a published price is read on the daily line and named an estimate.
 */
export function stepPoints(chart: LineSource, step: Granularity, curve?: DailyCurve): LineSource {
  if (step === "day") return { ...chart, paths: withoutNextDays(chart.paths) };
  const { runs, ...points } = steppedSeries(chart, step, curve);
  return {
    ...points,
    paths: runs.flatMap(({ run, points: shown }) =>
      shown.slice(1).map((point, index) => pathTo(shown[index] as StepPoint, point, run)),
    ),
  };
}

function steppedSeries(chart: LineSource, step: "week" | "month", curve: DailyCurve | undefined) {
  const value = chart.observations.find(({ id }) => id === "value")?.points ?? [];
  // An estimate is read on the line the chart draws, so a date has one, whatever range and step are chosen.
  const read =
    curve === undefined
      ? filledReader(withoutNextDays(chart.paths), chart.observations)
      : (time: number) => curveValue(curve, time);
  const runs = runsOf(value, chart.paths).map((run) => ({ run, points: pointsOf(run, step, read) }));
  const shown = runs.flatMap(({ points }) => points);
  const drawn = shown.map(({ factual, ...point }): ChartPoint =>
    factual === 1 && point.role !== "estimate" ? point : { ...point, role: "estimate" },
  );
  /** Net invested on a day: known where no money moved between the statements around it. */
  const investedAt = (time: number, invested: readonly ChartPoint[]): number | null => {
    const path = chart.paths.find(({ start, end }) => start < time && end >= time);
    const before = invested.findLast((point) => point.time < time);
    if (path?.tail === true) return centsToEuros(path.heldNetInvestedCents ?? null);
    return path?.heldNetInvestedCents == null ? null : (before?.value ?? null);
  };
  const stepped = (series: LineSource["series"]): LineSource["series"] =>
    series.map((entry) => {
      if (entry.markers === true) return entry;
      if (entry.id === "value") return { ...entry, points: drawn };
      const own = new Map(entry.points.map((point) => [point.time, point]));
      const points = shown.flatMap(({ time }): ChartPoint[] => {
        const recorded = own.get(time);
        if (recorded !== undefined) return [recorded];
        const invested = investedAt(time, entry.points);
        return invested === null ? [] : [{ time, value: invested }];
      });
      return { ...entry, points };
    });
  const series = stepped(chart.series);
  return {
    runs,
    series,
    observations: chart.observations === chart.series ? series : stepped(chart.observations),
  };
}

type Prices = { readonly line: MarketLine | undefined; readonly invested: EuroCents | null };

interface Shown {
  readonly from: IsoDate | null;
  readonly step: Granularity;
  /** The curve the chart draws this line from, where it has one. */
  readonly curve?: DailyCurve | undefined;
}

/** A line chart as its range and its step show it: the daily line with its prices, cut to the range, then its points. */
export function chartLine(
  model: Pick<OverviewModel, "dates">,
  chart: LineSource,
  prices: Prices,
  shown: Shown,
): LineSource & { readonly lead: RangeLead | null } {
  const { lead, ...daily } = startingAt(marketChart(model, chart, prices.line, prices.invested), shown.from);
  return { ...stepPoints(daily, shown.step, shown.curve), lead };
}

/** Only the points of a weekly or monthly step, for a chart that fills no days between them. */
export function chartPoints(
  model: Pick<OverviewModel, "dates">,
  chart: LineSource,
  prices: Prices,
  shown: Shown & { readonly step: "week" | "month" },
): LineSource["series"] {
  const daily = startingAt(marketChart(model, chart, prices.line, prices.invested), shown.from);
  return steppedSeries(daily, shown.step, shown.curve).series;
}
