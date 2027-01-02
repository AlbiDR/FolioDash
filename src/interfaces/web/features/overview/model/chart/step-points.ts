import {
  type ChartCurves,
  type DailyCurve,
  curveValue,
  dayAt,
  dailyCurve,
  roundedCurve,
  steppedCurve,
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
import type { MonthEndValue } from "../reports/month-kind";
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
 * The exact dates a step stands for between two days: every Sunday, or the last day of every month. Nothing ever moves or
 * replaces one, neither a statement of another day nor a weekend without prices (owner, 2026-12-30).
 */
export function stepDates(first: number, last: number, step: "week" | "month"): readonly number[] {
  const dates: number[] = [];
  for (let end = periodEnd(first, step); end < last; end = periodEnd(end + DAY_MILLISECONDS, step))
    if (end > first) dates.push(end);
  return dates;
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
function pointsOf(
  run: Run,
  step: "week" | "month",
  read: (time: number) => number | null,
  /** The day a range begins on, a point of its own like the first value. */
  opening: number | undefined,
): readonly StepPoint[] {
  const recorded = new Map(run.points.map((point) => [point.time, point]));
  const known = new Map(run.paths.flatMap((path) => path.days ?? []).map((day) => [day.time, day]));
  const first = (run.points[0] as ChartPoint).time;
  const last = run.paths.at(-1)?.end ?? (run.points.at(-1) as ChartPoint).time;
  const opens = opening !== undefined && opening > first && opening < last;
  const ends = [first, ...(opens ? [opening] : []), last];
  const times = [...new Set([...ends, ...stepDates(first, last, step)])].sort((a, b) => a - b);
  const points = times.flatMap((time): StepPoint[] => {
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
  // Where the line begins or ends it may be on any day, and only a date of the step is a point of it (owner, 2026-12-30).
  return points.map((point) => (periodEnd(point.time, step) === point.time ? point : { ...point, offStep: true }));
}

/** The entries for which `after` and then `before` hold, asked for from left to right, so a history is walked once. */
function windowOf<Entry>(entries: readonly Entry[]) {
  let first = 0;
  return (after: (entry: Entry) => boolean, before: (entry: Entry) => boolean): readonly Entry[] => {
    while (first < entries.length && !after(entries[first] as Entry)) first += 1;
    let end = first;
    while (end < entries.length && before(entries[end] as Entry)) end += 1;
    return entries.slice(first, end);
  };
}

/** The line of a run from each point of a step to the next. */
function pathsOf(run: Run, shown: readonly StepPoint[]): readonly EstimatedGapPath[] {
  const paths = windowOf(run.paths);
  const points = windowOf(run.points);
  return shown.slice(1).map((to, index) => {
    const from = shown[index] as StepPoint;
    return pathTo(
      from,
      to,
      paths(
        ({ end }) => end > from.time,
        ({ start }) => start < to.time,
      ),
      points(
        ({ time }) => time > from.time,
        ({ time }) => time < to.time,
      ),
    );
  });
}

/**
 * The line from one point of a step to the next, with the paths and the statements between them. Money that moved on the
 * way counts at its end (FD-033).
 */
function pathTo(
  from: StepPoint,
  to: StepPoint,
  within: readonly EstimatedGapPath[],
  recorded: readonly ChartPoint[],
): EstimatedGapPath {
  // Money counts at the statement that records it, so a statement after this point has not moved any yet.
  const moved = within
    .filter((path) => path.end <= to.time)
    .reduce((sum, path) => sum + path.endCents - path.beforeCashCents, 0);
  const held = new Set(within.map((path) => path.heldNetInvestedCents ?? null));
  const startCents = (from.value ?? 0) * 100;
  const endCents = (to.value ?? 0) * 100;
  const beforeCashCents = Math.max(0, endCents - moved);
  const inside = (time: number): boolean => time > from.time && time < to.time;
  const statements = recorded.map(({ time }) => ({ time, priced: 1, held: 1 }));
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

/** A value line over its whole history, as each step draws it. */
export interface WholeLine {
  /** Every day of it, on which every estimate is read. */
  readonly daily: DailyCurve;
  /**
   * The line through the points of a step: by Day the daily one, by Week and Month one through fewer points. `opening` is
   * the day a range begins on, a point of its own that the line has to pass.
   */
  readonly drawn: (step: Granularity, opening: number | undefined) => DailyCurve;
}

/** A chart's value lines over their whole history, by the id of the series each one draws. */
export type WholeLines = ReadonlyMap<string, WholeLine>;

export function wholeLines(
  model: Pick<OverviewModel, "dates">,
  lines: readonly {
    readonly id: string;
    /** The line from the first statement on. */
    readonly line: LineSource;
    readonly prices: Prices;
  }[],
  /** Rounded through its points, with no step where money moved: Value of each fund. */
  rounded = false,
): WholeLines {
  return new Map(
    lines.flatMap(({ id, line, prices }): [string, WholeLine][] => {
      const chart = marketChart(model, line, prices.line, prices.invested);
      const { paths, observations } = stepPoints(chart, "day");
      const curve = dailyCurve(paths, observations);
      const daily = curve === null ? null : throughMonthEnds(curve, prices.monthEnds);
      return daily === null
        ? []
        : [
            [
              id,
              {
                daily,
                drawn: steppedCurves(chart, daily, rounded, prices.monthEnds),
              },
            ],
          ];
    }),
  );
}

/**
 * The daily line with each month's last day at the value the month is measured on. It is the same straight line between
 * the same known values, except that core rounds every fund to the cent, so the two could be a cent or two apart.
 */
function throughMonthEnds(curve: DailyCurve, monthEnds: Prices["monthEnds"]): DailyCurve {
  if (monthEnds === undefined || monthEnds.size === 0) return curve;
  const value = curve.value.slice();
  const before = curve.before.slice();
  for (const [time, { cents }] of monthEnds) {
    const day = dayAt(curve, time);
    if (!(day in value) || Number.isNaN(value[day])) continue;
    value[day] = before[day] = centsToEuros(cents);
  }
  return { ...curve, value, before };
}

/** Each step's line, worked out when it is first asked for and then remembered. */
function steppedCurves(
  chart: LineSource,
  daily: DailyCurve,
  rounded: boolean,
  monthEnds: Prices["monthEnds"],
): WholeLine["drawn"] {
  const made = new Map<string, DailyCurve>();
  return (step, opening) => {
    if (step === "day" && !rounded) return daily;
    // By Day a range may begin on a month's last day, which the rounded line then has to pass as well.
    const start = step === "day" && monthEnds?.has(opening ?? NaN) !== true ? undefined : opening;
    const key = `${step} ${String(start)}`;
    const known = made.get(key);
    if (known !== undefined) return known;
    const { paths, observations } = stepPoints(chart, step, daily, opening);
    const own = step === "day" ? daily : steppedCurve(paths, observations, daily);
    const points = observations.find(({ id }) => id === "value")?.points ?? [];
    const prices = step === "day" ? paths.flatMap(({ days }) => days ?? []) : [];
    const curve = rounded
      ? roundedCurve(own, [
          ...[...points, ...prices].map(({ time }) => time),
          ...(step === "day" && start !== undefined ? [start] : []),
        ])
      : own;
    made.set(key, curve);
    return curve;
  };
}

/** The curves a chart draws its lines from in a step: each passes every point its series has. */
export function drawnCurves(whole: WholeLines, series: LineSource["series"], step: Granularity): ChartCurves {
  const opening = new Map(series.map(({ id, points }) => [id, points.find(({ value }) => value !== null)?.time]));
  return new Map([...whole].map(([id, line]) => [id, line.drawn(step, opening.get(id))]));
}

/**
 * The points of a weekly or monthly step (owner, 2026-12-30): the value on each Sunday or last day of a month, from
 * the first value of the range to the newest. A statement is a point where it falls on such a date. A date with neither
 * a statement nor a published price is read on the daily line and named an estimate.
 */
export function stepPoints(
  chart: LineSource,
  step: Granularity,
  curve?: DailyCurve,
  /** The day a range begins on, where the line starts before it. */
  opening?: number,
): LineSource {
  if (step === "day") return { ...chart, paths: withoutNextDays(chart.paths) };
  const { runs, ...points } = steppedSeries(chart, step, curve, opening);
  return {
    ...points,
    paths: runs.flatMap(({ run, points: shown }) => pathsOf(run, shown)),
  };
}

function steppedSeries(chart: LineSource, step: "week" | "month", curve: DailyCurve | undefined, opening?: number) {
  const value = chart.observations.find(({ id }) => id === "value")?.points ?? [];
  // An estimate is read on the daily line, so a date has one, whatever range and step are chosen.
  const read =
    curve === undefined
      ? filledReader(withoutNextDays(chart.paths), chart.observations)
      : (time: number) => curveValue(curve, time);
  const runs = runsOf(value, chart.paths).map((run) => ({
    run,
    points: pointsOf(run, step, read, opening),
  }));
  const shown = runs.flatMap(({ points }) => points);
  const drawn = shown.map(({ factual, ...point }): ChartPoint =>
    factual === 1 && point.role !== "estimate" ? point : { ...point, role: "estimate" },
  );
  /** Net invested on a day, asked for from left to right: known where no money moved between the statements around it. */
  const investedOn = (invested: readonly ChartPoint[]) => {
    let nextPath = 0;
    let nextPoint = 0;
    return (time: number): number | null => {
      while ((chart.paths[nextPath]?.end ?? Infinity) < time) nextPath += 1;
      while ((invested[nextPoint]?.time ?? Infinity) < time) nextPoint += 1;
      const path = chart.paths[nextPath];
      if (path === undefined || path.start >= time) return null;
      if (path.tail === true) return centsToEuros(path.heldNetInvestedCents ?? null);
      return path.heldNetInvestedCents == null ? null : (invested[nextPoint - 1]?.value ?? null);
    };
  };
  const stepped = (series: LineSource["series"]): LineSource["series"] =>
    series.map((entry) => {
      if (entry.markers === true) return entry;
      if (entry.id === "value") return { ...entry, points: drawn };
      const own = new Map(entry.points.map((point) => [point.time, point]));
      const investedAt = investedOn(entry.points);
      const points = shown.flatMap(({ time }): ChartPoint[] => {
        const recorded = own.get(time);
        if (recorded !== undefined) return [recorded];
        const invested = investedAt(time);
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

type Prices = {
  readonly line: MarketLine | undefined;
  readonly invested: EuroCents | null;
  /** The values the months are measured on; a line of prices has none. */
  readonly monthEnds?: ReadonlyMap<number, MonthEndValue>;
};

interface Shown {
  readonly from: IsoDate | null;
  readonly step: Granularity;
  /** The daily line of the whole history, where the chart is drawn from one. */
  readonly curve?: DailyCurve | undefined;
}

/** A line chart as its range and its step show it: the daily line with its prices, cut to the range, then its points. */
export function chartLine(
  model: Pick<OverviewModel, "dates">,
  chart: LineSource,
  prices: Prices,
  shown: Shown,
): LineSource & { readonly lead: RangeLead | null } {
  const whole = marketChart(model, chart, prices.line, prices.invested);
  const { lead, ...daily } = startingAt(whole, shown.from, prices.monthEnds);
  return { ...stepPoints(daily, shown.step, shown.curve), lead };
}

/** Only the points of a weekly or monthly step, for a chart that fills no days between them. */
export function chartPoints(
  model: Pick<OverviewModel, "dates">,
  chart: LineSource,
  prices: Prices,
  shown: Shown & { readonly step: "week" | "month" },
): LineSource["series"] {
  const daily = startingAt(marketChart(model, chart, prices.line, prices.invested), shown.from, prices.monthEnds);
  return steppedSeries(daily, shown.step, shown.curve).series;
}
