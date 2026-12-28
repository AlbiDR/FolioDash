import type { JSX } from "preact";
import { availableRanges, type ChartRange, rangeStart } from "./model/chart/chart-range";
import { LineChart } from "../../presentation/charts/line-chart";
import type { ChartSeries } from "../../presentation/charts/line-chart-geometry";
import { estimatedGaps, estimatedPriceGaps } from "../../presentation/charts/estimate/estimated-gap";
import {
  euroLabel,
  euroAxisLabel,
  monthLabel,
  observationName,
  priceAxisLabel,
  priceLabel,
} from "./model/chart/chart-data";
import { countBreaks, countChangeName, countChangeNote } from "./model/chart/count-changes";
import type { OverviewModel } from "./model/overview-model";
import { usePrivacy } from "../../presentation/privacy/privacy";
import { countOf } from "../../presentation/count-text";
import { formatDateLong, type IsoDate, utcMidnight } from "../../../../core/values/iso-date";
import { type EuroCents, centsToEuros } from "../../../../core/values/money";
import { CardDialog } from "../../shared/controls/dialog/card-dialog";
import { HistoryTable } from "./history-table";
import { historyRow } from "./model/history/history-row";
import { FundValueCard } from "./cards/fund-value-card";
import { fundColors } from "./model/fund-colors";
import { type PointBucket, pointBuckets, pointIndexes, steppedEndpoints } from "./model/chart/chart-points";
import { usePointStep } from "./use-point-step";
import { RowLink } from "../../shared/controls/row-link";
import { Card } from "../../shared/controls/cards/card";
import { EmptyNote } from "../../shared/ui/empty-note";

/** One stretch of consecutive statements drawn while nothing is held, with the Closed Gain the sale left. */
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
      runs.push({ from: time, to: time, closedGain: closedGain[index] ?? null });
      inside = true;
    }
  });
  return runs;
}

/** Statements shown before the rest go behind a disclosure, so a long history does not push the page's end away. */
const HISTORY_RECENT = 12;

/**
 * One fund (portfolio-mobile-redesign.md, A fund's page): its Fund value card, Performance, Value per share, then its
 * statement history. The whole comes first and its parts after: on a wide page Performance stands beside the card and Value
 * per share takes the row below them (fund.css). Both charts carry the shared time range and step.
 */
export function FundView(props: {
  readonly model: OverviewModel;
  readonly isin: string;
  readonly range: ChartRange;
  readonly onRangeChange: (range: ChartRange) => void;
}): JSX.Element {
  const step = usePointStep(props.model.dates, props.range);
  const hidden = usePrivacy();
  const fund = props.model.funds.find((entry) => entry.isin === props.isin);
  if (fund === undefined) {
    return (
      <section class="screen" aria-labelledby="fund-heading">
        <Card title="Fund not found" titleId="fund-heading" subtitle="No fund with that identifier is in your history.">
          <RowLink href="#overview">See the funds you hold</RowLink>
        </Card>
      </section>
    );
  }

  const { dates } = props.model;
  const start = rangeStart(dates, props.range);
  const shown = dates.slice(start);
  // The statements that stand for a point: each one, or the last of every week or month inside the range.
  const indexes =
    step.points === undefined || step.points === "day"
      ? shown.map((_, offset) => start + offset)
      : pointIndexes(dates, start, step.points);
  const timeAt = (index: number): number => utcMidnight(dates[index] as IsoDate);
  const closes = new Map(props.model.months.map((month) => [month.date, month.period]));
  // A sold fund is drawn at zero until it is bought again (OverviewFund.plotted), so the line breaks only where it is
  // first opened or after a stretch with nothing drawn.
  const lineValues = fund.plotted?.values ?? fund.values;
  const lineInvested = fund.plotted?.netInvested ?? fund.netInvested;
  // While nothing is held the dashed line runs along zero (OverviewFund.plotted.shownNetInvested); the estimated days
  // between statements keep the real figures above.
  const shownInvested = fund.plotted?.shownNetInvested ?? lineInvested;
  // Nothing is held from the first statement that records a sold-out fund to the last one before it is bought again.
  const idleSpans = idleRuns(dates, fund.plotted?.idle ?? [], fund.plotted?.closedGain ?? []);
  const idleAt = (time: number): boolean => idleSpans.some(({ from, to }) => time >= from && time <= to);
  // Where nothing is held the popup says only what the sale left, the fund's Closed Gain (core `closedGains`).
  const idleReading = (time: number): { readonly label: string; readonly value: number } | null => {
    const cents = idleSpans.find(({ from, to }) => time >= from && time <= to)?.closedGain ?? null;
    const euros = centsToEuros(cents);
    return euros === null ? null : { label: "Closed Gain", value: euros };
  };
  const estimateEndpoints = shown.map((date, offset) => {
    const index = start + offset;
    const action = fund.actions?.[index];
    return {
      time: utcMidnight(date),
      valueCents: lineValues[index] ?? null,
      netInvestedCents: lineInvested[index] ?? null,
      cashUnmoved: fund.cashUnmoved?.[index] === true,
      breakBefore:
        action === undefined || action === null || action === "Start" || (lineValues[index - 1] ?? null) === null,
    };
  });
  const estimateIntervals = estimatedGaps(steppedEndpoints(estimateEndpoints, start, indexes));
  const valuePoint = (index: number) => {
    const period = closes.get(dates[index] as IsoDate);
    return {
      time: timeAt(index),
      value: centsToEuros(lineValues[index] ?? null),
      breakBefore: estimateEndpoints[index - start]?.breakBefore ?? true,
      role: period === undefined ? ("statement" as const) : ("close" as const),
    };
  };
  const investedPoint = (index: number) => ({
    time: timeAt(index),
    value: centsToEuros(shownInvested[index] ?? null),
  });
  const seriesOf = (at: readonly number[]): ChartSeries[] => [
    { id: "value", label: "Fund value", points: at.map(valuePoint) },
    { id: "invested", label: "Net invested", dashed: true, points: at.map(investedPoint) },
  ];
  const series = seriesOf(indexes);
  // What one share was worth on each statement whose units are known (FD-034, core `knownUnits`); elsewhere a gap.
  const priceAt = (index: number): number | null => fund.prices?.[index] ?? null;
  // The line stops and starts again where the shares were counted anew with no money moved: the prices on both sides are
  // of different shares.
  const countChanges = fund.countChanges ?? [];
  const restarts = countBreaks(countChanges, start, indexes);
  const restartTimes = new Set([...restarts].map(timeAt));
  const restartNote = countChangeNote(dates, countChanges, start, hidden);
  const nameOf = observationName(dates, props.model.labels);
  const priceEndpoints = steppedEndpoints(
    shown.map((date, offset) => ({
      time: utcMidnight(date),
      price: priceAt(start + offset),
      breakBefore: estimateEndpoints[offset]?.breakBefore ?? true,
    })),
    start,
    indexes,
  ).map((endpoint, at) => (restarts.has(indexes[at] ?? -1) ? { ...endpoint, breakBefore: true } : endpoint));
  const priceSeries: ChartSeries[] = [
    {
      // The one filled line of a chart is the series named "value", so the price takes that name here.
      id: "value",
      label: "Value per share",
      points: indexes.map((index) => ({
        time: timeAt(index),
        value: priceAt(index),
        breakBefore: restarts.has(index) || (estimateEndpoints[index - start]?.breakBefore ?? true),
        role: closes.has(dates[index] as IsoDate) ? ("close" as const) : ("statement" as const),
      })),
    },
  ];
  const priceIntervals = estimatedPriceGaps(priceEndpoints);
  // Without a price in any period there is no other period to choose, so that chart is only its note.
  const priced = fund.prices?.some((price) => price !== null) === true;
  const priceBuckets: ReadonlyMap<number, PointBucket> =
    step.points === "week" || step.points === "month"
      ? new Map(
          pointBuckets(
            dates,
            dates.map((_, index) => priceAt(index)),
            start,
            step.points,
          ).map((bucket) => [timeAt(bucket.index), bucket] as const),
        )
      : new Map();
  const everyNote =
    step.points === undefined || step.points === "day" ? "" : ` Each point is the last statement of a ${step.points}.`;
  const buckets: ReadonlyMap<number, PointBucket> =
    step.points === "week" || step.points === "month"
      ? new Map(
          pointBuckets(
            dates,
            lineValues.map((value) => centsToEuros(value)),
            start,
            step.points,
          ).map((bucket) => [timeAt(bucket.index), bucket] as const),
        )
      : new Map();
  const lastIndex = fund.values.findLastIndex((value) => value !== null);
  const lastDate = lastIndex < 0 ? undefined : dates[lastIndex];
  const color = fundColors(props.model.funds).get(fund.isin);
  const rows = dates
    .map((date, index) => historyRow(fund, date, index))
    .filter((row) => row.value !== null)
    .reverse();
  const recent = rows.slice(0, HISTORY_RECENT);
  const earlier = rows.slice(HISTORY_RECENT);
  const oldest = earlier.at(-1)?.date;
  // A long recent list reads in two columns where there is room, so a date and its figures stay close together.
  const half = Math.ceil(recent.length / 2);
  const columns = recent.length > 6 ? [recent.slice(0, half), recent.slice(half)] : [recent];

  return (
    <section aria-labelledby="fund-value-heading" class="dash portfolio-dashboard fund-page">
      <FundValueCard fund={fund} lastDate={lastDate} color={color} />
      <div class="cell-8 portfolio-trend">
        <LineChart
          id="fund-chart"
          inspectionTooltip
          fillHeight
          updateKey={props.range}
          title="Performance"
          rings="always"
          note={`Fund value against net invested.${
            step.points === undefined || step.points === "day"
              ? ""
              : ` Each point is the last statement of a ${step.points}.`
          }`}
          range={{ value: props.range, options: availableRanges(props.model.dates), onChange: props.onRangeChange }}
          {...step.chartProps(buckets)}
          description="Two lines over time for this fund: its value, and the cash invested in it, dashed."
          series={series}
          estimatedIntervals={estimateIntervals}
          estimateObservations={series}
          idleAt={idleAt}
          idleReading={idleReading}
          fillFirst
          formatTime={monthLabel}
          nameObservation={observationName(props.model.dates, props.model.labels)}
          formatValue={euroLabel}
          formatAxisValue={euroAxisLabel}
          emptyMessage="This fund has no value to plot yet."
        />
      </div>
      <div class="cell-12 fund-price">
        <LineChart
          id="fund-price-chart"
          inspectionTooltip
          updateKey={props.range}
          title="Value per share"
          {...(restartNote === undefined ? {} : { subtitle: restartNote })}
          rings="always"
          revealsNoAmount
          {...(priced
            ? {
                range: {
                  value: props.range,
                  options: availableRanges(props.model.dates),
                  onChange: props.onRangeChange,
                },
              }
            : {})}
          note={`What one share was worth in euros on each saved statement: the fund's value over its shares. It moves only with the market, whatever you paid in or took out. A statement without a number of shares uses the nearest one that has it, as long as no money moved between them; otherwise it leaves a gap.${everyNote}`}
          {...step.chartProps(priceBuckets)}
          description="One line over time for this fund: what one share was worth in euros, with gaps where the number of shares is not known."
          series={priceSeries}
          estimatedIntervals={priceIntervals}
          estimateObservations={priceSeries}
          fillFirst
          formatTime={monthLabel}
          nameObservation={(time) => (restartTimes.has(time) ? countChangeName(nameOf(time)) : nameOf(time))}
          formatValue={priceLabel}
          formatAxisValue={priceAxisLabel}
          emptyMessage="No saved statement gives this fund's number of shares yet, so there is no value per share to plot."
        />
      </div>
      <Card
        as="section"
        class="cell-12 fund-history"
        title="Statement history"
        titleId="fund-history-heading"
        subtitle={
          <>
            {rows.length > recent.length
              ? `${String(recent.length)} of ${String(rows.length)} statements`
              : countOf(rows.length, "statement")}
            {" · newest first"}
          </>
        }
      >
        {rows.length === 0 ? (
          <EmptyNote icon="calendar">This fund has no statements yet.</EmptyNote>
        ) : (
          <>
            <div class="statement-columns">
              {columns.map((part, index) => (
                <HistoryTable
                  key={part[0]?.date ?? index}
                  rows={part}
                  month="short"
                  continued={index > 0}
                  label={`${fund.name} recent statement values${columns.length > 1 ? `, part ${String(index + 1)}` : ""}`}
                />
              ))}
            </div>
            {earlier.length > 0 && (
              <CardDialog
                summary="Earlier statements"
                title={`${fund.name}: earlier statements`}
                class="earlier-statements"
                description={
                  <>
                    {earlier.length} more{oldest === undefined ? "" : `, back to ${formatDateLong(oldest)}`}.
                  </>
                }
              >
                <HistoryTable rows={earlier} month="short" label={`${fund.name} earlier statement values`} />
              </CardDialog>
            )}
          </>
        )}
        <RowLink href="#months">Compare all statements month by month</RowLink>
      </Card>
    </section>
  );
}
