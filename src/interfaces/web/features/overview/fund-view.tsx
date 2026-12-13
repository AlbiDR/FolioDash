import type { JSX } from "preact";
import { availableRanges, type ChartRange, rangeStart } from "./model/chart/chart-range";
import { LineChart } from "../../presentation/charts/line-chart";
import type { ChartSeries } from "../../presentation/charts/line-chart-geometry";
import { estimatedGaps } from "../../presentation/charts/estimate/estimated-gap";
import { euroLabel, euroAxisLabel, monthLabel, observationName } from "./model/chart/chart-data";
import type { OverviewModel } from "./model/overview-model";
import { Icon } from "../../shared/ui/icons";
import { countOf } from "../../presentation/count-text";
import { formatDateLong, type IsoDate, utcMidnight } from "../../../../core/values/iso-date";
import { centsToEuros } from "../../../../core/values/money";
import { Disclosure } from "../../shared/controls/disclosure";
import { HistoryTable } from "./history-table";
import { FundValueCard } from "./cards/fund-value-card";
import { fundColourSlots } from "./model/fund-colours";
import { type PointBucket, pointBuckets, pointIndexes } from "./model/chart/chart-points";
import { usePointStep } from "./use-point-step";

/** Statements shown before the rest go behind a disclosure, so a long history does not push the page's end away. */
const HISTORY_RECENT = 12;

/**
 * One fund (portfolio-mobile-redesign.md, A fund's page): its Fund value card beside the Performance chart, then its
 * statement history. The card and the chart are the Portfolio's, for one fund, on the shared time range and step.
 */
export function FundView(props: {
  readonly model: OverviewModel;
  readonly isin: string;
  readonly range: ChartRange;
  readonly onRangeChange: (range: ChartRange) => void;
}): JSX.Element {
  const step = usePointStep(props.model.dates, props.range);
  const fund = props.model.funds.find((entry) => entry.isin === props.isin);
  if (fund === undefined) {
    return (
      <section class="screen" aria-labelledby="fund-heading">
        <div class="card">
          <h2 id="fund-heading" class="card-title">
            Fund not found
          </h2>
          <p>No fund with that identifier is in the ledger.</p>
        </div>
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
  const estimateEndpoints = shown.map((date, offset) => {
    const index = start + offset;
    const action = fund.actions?.[index];
    const previous = fund.actions?.[index - 1];
    return {
      time: utcMidnight(date),
      valueCents: fund.values[index] ?? null,
      netInvestedCents: fund.netInvested[index] ?? null,
      cashUnmoved: fund.cashUnmoved?.[index] === true,
      breakBefore:
        action === undefined || action === null || action === "Start" || action === "Reopen" || previous === "Close",
    };
  });
  const estimateIntervals = estimatedGaps(estimateEndpoints);
  const valuePoint = (index: number) => {
    const period = closes.get(dates[index] as IsoDate);
    return {
      time: timeAt(index),
      value: centsToEuros(fund.values[index] ?? null),
      breakBefore: estimateEndpoints[index - start]?.breakBefore ?? true,
      role: period === undefined ? ("statement" as const) : ("close" as const),
    };
  };
  const investedPoint = (index: number) => ({
    time: timeAt(index),
    value: centsToEuros(fund.netInvested[index] ?? null),
  });
  const seriesOf = (at: readonly number[]): ChartSeries[] => [
    { id: "value", label: "Fund value", points: at.map(valuePoint) },
    { id: "invested", label: "Net invested", dashed: true, points: at.map(investedPoint) },
  ];
  const series = seriesOf(indexes);
  // The estimate marks are read against every statement, as the Portfolio's chart does, not only the ones drawn.
  const everyStatement = seriesOf(shown.map((_, offset) => start + offset));
  const buckets: ReadonlyMap<number, PointBucket> =
    step.points === "week" || step.points === "month"
      ? new Map(
          pointBuckets(
            dates,
            fund.values.map((value) => centsToEuros(value)),
            start,
            step.points,
          ).map((bucket) => [timeAt(bucket.index), bucket] as const),
        )
      : new Map();
  const lastIndex = fund.values.findLastIndex((value) => value !== null);
  const lastDate = lastIndex < 0 ? undefined : dates[lastIndex];
  const slot = fundColourSlots(props.model.funds).get(fund.isin) ?? 1;
  const rows = dates
    .map((date, index) => ({ date, value: fund.values[index] ?? null, netInvested: fund.netInvested[index] ?? null }))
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
      <FundValueCard fund={fund} lastDate={lastDate} slot={slot} />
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
          estimateObservations={everyStatement}
          fillFirst
          formatTime={monthLabel}
          nameObservation={observationName(props.model.dates, props.model.labels)}
          formatValue={euroLabel}
          formatAxisValue={euroAxisLabel}
          emptyMessage="This fund has no value to plot yet."
        />
      </div>
      <section class="card cell-12 fund-history" aria-labelledby="fund-history-heading">
        <h2 id="fund-history-heading" class="card-title">
          Statement history
        </h2>
        <p class="card-subtitle">
          {rows.length > recent.length
            ? `${String(recent.length)} of ${String(rows.length)} statements`
            : countOf(rows.length, "statement")}
          {" · newest first"}
        </p>
        {rows.length === 0 ? (
          <p class="empty-note">This fund has no statements yet.</p>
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
              <Disclosure
                summary="Earlier statements"
                description={
                  <>
                    {earlier.length} more{oldest === undefined ? "" : `, back to ${formatDateLong(oldest)}`}.
                  </>
                }
              >
                <HistoryTable rows={earlier} month="short" label={`${fund.name} earlier statement values`} />
              </Disclosure>
            )}
          </>
        )}
        <a class="row-link plain" href="#months">
          <span>Compare all statements month by month</span>
          <Icon name="chevron" size={18} />
        </a>
      </section>
    </section>
  );
}
