import { type IsoDate, utcMidnight } from "../../../../../../core/values/iso-date";
import { type EuroCents, centsToEuros } from "../../../../../../core/values/money";
import { estimatedGaps, estimatedPriceGaps } from "../../../../presentation/charts/estimate/estimated-gap";
import { marketKind } from "../../../../presentation/charts/estimate/market-day";
import type { ChartPoint, ChartSeries } from "../../../../presentation/charts/line-chart-geometry";
import type { RangeWindow } from "./chart-range";
import type { Granularity } from "./chart-points";
import type { LineSource } from "./market-points";
import { chartLine, chartPoints, drawnCurves, type WholeLines, wholeLines } from "./step-points";
import type { ChartCurves, DailyCurve } from "../../../../presentation/charts/curve/daily-curve";
import { isMonthEnd } from "../../../../../../core/portfolio/dated/month-ends";
import { monthEndValues } from "../reports/month-kind";
import type { OverviewFund, OverviewModel } from "../overview-model";
import { memoizeLast } from "../../../../shared/memo";

type PointKind = Required<Pick<ChartPoint, "role" | "detail">>;

interface FundPoints {
  readonly value: readonly ChartPoint[];
  readonly invested: readonly ChartPoint[];
}

/** One stretch of consecutive statements drawn while nothing is held, with the Closed gain the sale left. */
export interface IdleSpan {
  readonly from: number;
  readonly to: number;
  readonly closedGain: EuroCents | null;
}

/** The stretches, from first to last statement, of each run of consecutive statements drawn while nothing is held. */
export function idleRuns(
  dates: readonly IsoDate[],
  idle: readonly boolean[],
  closedGain: readonly (EuroCents | null)[] = [],
): readonly IdleSpan[] {
  const runs: { from: number; to: number; closedGain: EuroCents | null }[] = [];
  let inside = false;
  dates.forEach((date, index) => {
    const time = utcMidnight(date);
    if (idle[index] !== true) inside = false;
    else if (inside) (runs.at(-1) as { to: number }).to = time;
    else {
      runs.push({
        from: time,
        to: time,
        closedGain: closedGain[index] ?? null,
      });
      inside = true;
    }
  });
  return runs;
}

/** Whether the fund's line starts at a statement: it is opened or bought again there, or had no value before it. */
export function startsLine(fund: OverviewFund, index: number): boolean {
  const action = fund.actions?.[index];
  const values = fund.plotted?.values ?? fund.values;
  return action === undefined || action === null || action === "Start" || (values[index - 1] ?? null) === null;
}

/**
 * One fund's value and net invested from a statement on, as recorded. A sold fund is drawn at zero until it is bought
 * again (OverviewFund.plotted). While nothing is held the dashed line runs along zero; the estimated days between
 * statements keep the real figures.
 */
export function fundLine(model: Pick<OverviewModel, "dates">, fund: OverviewFund, start: number): LineSource {
  const values = fund.plotted?.values ?? fund.values;
  const invested = fund.plotted?.netInvested ?? fund.netInvested;
  const shownInvested = fund.plotted?.shownNetInvested ?? invested;
  const shown = model.dates.slice(start).map((date, offset) => ({
    date,
    time: utcMidnight(date),
    index: start + offset,
  }));
  const paths = estimatedGaps(
    shown.map(({ time, index }) => ({
      time,
      valueCents: values[index] ?? null,
      netInvestedCents: invested[index] ?? null,
      cashUnmoved: fund.cashUnmoved?.[index] === true,
      breakBefore: startsLine(fund, index),
    })),
    true,
  );
  const series: ChartSeries[] = [
    {
      id: "value",
      label: "Fund value",
      points: shown.map(({ date, time, index }) => ({
        time,
        value: centsToEuros(values[index] ?? null),
        breakBefore: startsLine(fund, index),
        role: isMonthEnd(date) ? "close" : "statement",
      })),
    },
    {
      id: "invested",
      label: "Net invested",
      dashed: true,
      points: shown.map(({ time, index }) => ({
        time,
        value: centsToEuros(shownInvested[index] ?? null),
      })),
    },
  ];
  return { paths, series, observations: series };
}

/** What one share was worth on each statement from `start` on whose units are known (FD-034, core `knownUnits`). */
export function priceLine(model: Pick<OverviewModel, "dates">, fund: OverviewFund, start: number): LineSource {
  const shown = model.dates.slice(start).map((date, offset) => {
    const index = start + offset;
    return {
      time: utcMidnight(date),
      price: fund.prices?.[index] ?? null,
      // The line starts again where the shares were counted anew with no money moved: the prices on both sides are of
      // different shares.
      breakBefore: startsLine(fund, index) || (fund.countChanges?.[index] ?? null) !== null,
      role: isMonthEnd(date) ? ("close" as const) : ("statement" as const),
    };
  });
  const series: ChartSeries[] = [
    {
      // The one filled line of a chart is the series named "value", so the price takes that name here.
      id: "value",
      label: "Value per share",
      points: shown.map(({ time, price, breakBefore, role }) => ({
        time,
        value: price,
        breakBefore,
        role,
      })),
    },
  ];
  return {
    paths: estimatedPriceGaps(shown, true),
    series,
    observations: series,
  };
}

/** What a fund's days after its newest statement are drawn from: its prices, and what is invested meanwhile. */
const pricesOf = (model: Pick<OverviewModel, "now">, fund: OverviewFund) => ({
  line: fund.marketValue,
  monthEnds: monthEndValues(model, fund.isin),
  invested: (fund.plotted?.netInvested ?? fund.netInvested).at(-1) ?? null,
});

const sharePricesOf = (fund: OverviewFund) => ({
  line: fund.marketShare,
  invested: null,
});

/** Every fund's line over its whole history, by ISIN: the line of the fund's own page. */
export function wholeFundLines(model: Pick<OverviewModel, "dates" | "now" | "funds">): WholeLines {
  return wholeLines(
    model,
    model.funds.map((fund) => ({
      id: fund.isin,
      line: fundLine(model, fund, 0),
      prices: pricesOf(model, fund),
    })),
    true,
  );
}

/** What the two charts of a fund's own page show in a range and a step, and the curves they are drawn from. */
export const fundPageLines = memoizeLast(
  (model: OverviewModel, fund: OverviewFund, from: IsoDate | null, start: number, step: Granularity) => {
    const whole = wholePageLines(model, fund);
    const shown = (
      lines: WholeLines,
      line: LineSource,
      prices: Parameters<typeof chartLine>[2],
    ): ReturnType<typeof chartLine> & { readonly curves: ChartCurves } => {
      const drawn = chartLine(model, line, prices, {
        from,
        step,
        curve: lines.get("value")?.daily,
      });
      return { ...drawn, curves: drawnCurves(lines, drawn.series, step) };
    };
    return {
      value: shown(whole.value, fundLine(model, fund, start), pricesOf(model, fund)),
      price: shown(whole.price, priceLine(model, fund, start), sharePricesOf(fund)),
    };
  },
);

const wholePageLines = memoizeLast((model: OverviewModel, fund: OverviewFund) => ({
  value: wholeLines(model, [
    {
      id: "value",
      line: fundLine(model, fund, 0),
      prices: pricesOf(model, fund),
    },
  ]),
  price: wholeLines(model, [
    {
      id: "value",
      line: priceLine(model, fund, 0),
      prices: sharePricesOf(fund),
    },
  ]),
}));

/**
 * One fund's two lines on Value of each fund: its statements inside the range, and its newest published price, where the
 * figures beside the chart stand. A range that begins between two statements begins on the fund's first price inside it;
 * a range of weeks (`everyDay`) has every price, because it may hold no statement at all. A weekly or monthly step has the
 * points of the fund's own page.
 */
export function fundPoints(
  model: Pick<OverviewModel, "dates" | "now">,
  fund: OverviewFund,
  window: RangeWindow,
  step: Granularity,
  everyDay: boolean,
  /** The fund's daily line, which its estimates are read on. */
  curve?: DailyCurve,
): FundPoints {
  const { dates, now } = model;
  if (step !== "day") {
    const series = chartPoints(model, fundLine(model, fund, window.start), pricesOf(model, fund), {
      from: window.from,
      step,
      curve,
    });
    return {
      value: series[0]?.points ?? [],
      invested: series[1]?.points ?? [],
    };
  }
  const values = fund.plotted?.values ?? fund.values;
  const invested = fund.plotted?.shownNetInvested ?? fund.netInvested;
  const first = window.from === null ? -Infinity : utcMidnight(window.from);
  const timeAt = (index: number): number => utcMidnight(dates[index] as IsoDate);
  const inside = dates.flatMap((_, index) => (index >= window.start && timeAt(index) >= first ? [index] : []));
  /** What a published price gives, which its dot says (UI-57). */
  const priced: PointKind = {
    role: "estimate",
    detail: marketKind({ priced: 1, held: 1 }),
  };
  const points = new Map<
    number,
    {
      readonly value: EuroCents | null;
      readonly invested: EuroCents | null;
      readonly kind?: PointKind;
    }
  >();
  for (const index of inside)
    points.set(timeAt(index), {
      value: values[index] ?? null,
      invested: invested[index] ?? null,
    });
  const lead = window.from !== null && inside[0] !== window.start;
  // A range that begins on a month's last day begins on what that month is measured on, as Performance does.
  const end = lead ? monthEndValues(model, fund.isin).get(first) : undefined;
  if (end !== undefined)
    points.set(first, {
      value: end.cents,
      invested: end.invested,
      kind: {
        role: "estimate",
        detail: marketKind({ priced: Math.min(end.priced, 1), held: 1 }),
      },
    });
  if (everyDay || (lead && end === undefined)) {
    const opening = inside.length === 0 ? Infinity : timeAt(inside[0] as number);
    const days = (fund.marketValue?.stretches ?? []).flatMap((stretch) => {
      const index = dates.findIndex((date) => utcMidnight(date) === stretch.start);
      const before = invested[index] ?? null;
      // Money that moved before the next statement leaves the days between without a known amount invested.
      const held = stretch.end === null || invested[index + 1] === before ? before : null;
      return stretch.days
        .filter(({ time }) => time >= first)
        .map(({ time, cents }) => ({
          time,
          value: cents as EuroCents,
          invested: held,
          kind: priced,
        }));
    });
    for (const day of everyDay ? days : days.slice(0, 1))
      if (!points.has(day.time) && (everyDay || day.time < opening)) points.set(day.time, day);
  }
  if (now !== null && now.market !== null && fund.status !== "closed" && fund.latest !== null)
    points.set(utcMidnight(now.date), {
      value: fund.latest.value,
      invested: fund.latest.netInvested,
      kind: priced,
    });
  const ordered = [...points].sort(([one], [other]) => one - other);
  return {
    value: ordered.map(([time, point]) => ({
      time,
      value: centsToEuros(point.value),
      ...point.kind,
    })),
    invested: ordered.flatMap(([time, point]) =>
      point.invested === null && !inside.some((index) => timeAt(index) === time)
        ? []
        : [{ time, value: centsToEuros(point.invested) }],
    ),
  };
}
