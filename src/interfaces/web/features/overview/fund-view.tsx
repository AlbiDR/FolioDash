import type { JSX } from "preact";
import { availableRanges, type ChartRange, isWeeks, namesDays, pricedTo, rangeWindow } from "./model/chart/chart-range";
import { LineChart } from "../../presentation/charts/line-chart";
import {
  dayLabel,
  euroLabel,
  euroAxisLabel,
  monthLabel,
  observationName,
  priceAxisLabel,
  priceLabel,
} from "./model/chart/chart-data";
import { countChangeName, countChangeNote } from "./model/chart/count-changes";
import type { OverviewFund, OverviewModel } from "./model/overview-model";
import { usePrivacy } from "../../presentation/privacy/privacy";
import { type IsoDate, utcMidnight } from "../../../../core/values/iso-date";
import { type EuroCents, centsToEuros } from "../../../../core/values/money";
import { FundValueCard } from "./cards/fund-value-card";
import { fundColors } from "./model/fund-colors";
import { memoizeLast } from "../../shared/memo";
import { fundPageLines } from "./model/chart/fund-lines";
import { periodGain } from "./model/chart/period-gain";
import { PeriodGainLine } from "./period-gain-line";
import { usePointStep } from "./use-point-step";
import { RowLink } from "../../shared/controls/row-link";
import { Card } from "../../shared/controls/cards/card";
import type { Corrections } from "../../presentation/statement-fix/corrections";
import { goneSentence, StatementHistory } from "./statements/statement-history";
import { FixDialog, FixResult } from "../../presentation/statement-fix/fix-dialog";
import { useFixing } from "../../presentation/statement-fix/use-fixing";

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

/** Where a sold fund's line runs while nothing is held, from the statement that records the sale to the last before it is bought again. */
const idleFor = memoizeLast((dates: readonly IsoDate[], fund: OverviewFund) => {
  const spans = idleRuns(dates, fund.plotted?.idle ?? [], fund.plotted?.closedGain ?? []);
  const spanAt = (time: number): IdleSpan | undefined => spans.find(({ from, to }) => time >= from && time <= to);
  return {
    at: (time: number): boolean => spanAt(time) !== undefined,
    /** The popup says only what the sale left there, the fund's Closed gain (core `closedGains`). */
    reading: (time: number): { readonly label: string; readonly value: number } | null => {
      const value = centsToEuros(spanAt(time)?.closedGain ?? null);
      return value === null ? null : { label: "Closed gain", value };
    },
  };
});

/**
 * One fund (portfolio-mobile-redesign.md, A fund's page): its Fund value card, Performance, Value per share, then its
 * statement history. The whole comes first and its parts after: on a wide page Performance stands beside the card and Value
 * per share takes the row below them (fund.css). Both charts carry the shared time range and step.
 */
export function FundView(props: Parameters<typeof FundPage>[0]): JSX.Element {
  // Keyed by what can be changed, so a page opened in another spreadsheet starts with nothing picked.
  return <FundPage key={props.corrections?.workbookId ?? ""} {...props} />;
}

function FundPage(props: {
  readonly model: OverviewModel;
  readonly isin: string;
  readonly range: ChartRange;
  readonly onRangeChange: (range: ChartRange) => void;
  /** Left out where the history cannot be changed, as in the demo. */
  readonly corrections?: Corrections | undefined;
}): JSX.Element {
  const fund = props.model.funds.find((entry) => entry.isin === props.isin);
  const market = fund?.marketValue !== undefined;
  const step = usePointStep(props.model.dates, props.range, market);
  const hidden = usePrivacy();
  const { corrections } = props;
  const fix = useFixing(corrections, { fallback: ".fund-history .fix-start" });
  const dialog = corrections !== undefined && <FixDialog corrections={corrections} fix={fix} isin={props.isin} />;
  // The panel stands after the page in both cases, so it stays the same one when the fund goes with its only statement.
  const framed = (page: JSX.Element): JSX.Element => (
    <>
      {page}
      {dialog}
    </>
  );
  if (fund === undefined) {
    return framed(
      <section class="screen" aria-labelledby="fund-heading">
        <Card title="Fund not found" titleId="fund-heading" subtitle="No fund with that identifier is in your history.">
          {/* Losing its only statement leaves nothing of a fund: the answer and the way back stay here. */}
          {corrections !== undefined && (
            <FixResult fix={fix} putBack>
              {goneSentence(fix)}
            </FixResult>
          )}
          <RowLink href="#overview">See the funds you hold</RowLink>
        </Card>
      </section>,
    );
  }

  const { dates } = props.model;
  const priced = pricedTo(props.model);
  const window = rangeWindow(dates, props.range, priced);
  const { from, start } = window;
  // A sold fund is drawn at zero until it is bought again (OverviewFund.plotted), so the line breaks only where it is
  // first opened or after a stretch with nothing drawn.
  const lineValues = fund.plotted?.values ?? fund.values;
  const lineInvested = fund.plotted?.netInvested ?? fund.netInvested;
  const idle = idleFor(dates, fund);
  // The value per share stops and starts again on these statements (`priceLine`).
  const countChanges = fund.countChanges ?? [];
  const restartTimes = new Set(
    countChanges.flatMap((change, index) => (change === null ? [] : [utcMidnight(dates[index] as IsoDate)])),
  );
  const restartNote = countChangeNote(dates, countChanges, start, hidden);
  const nameOf = observationName(dates, props.model.labels);
  // Without a price in any period there is no other period to choose, so that chart is only its note.
  const hasPrices = fund.prices?.some((price) => price !== null) === true;
  const lastIndex = fund.values.findLastIndex((value) => value !== null);
  const lastDate = fund.pricedOn ?? (lastIndex < 0 ? undefined : dates[lastIndex]);
  const color = fundColors(props.model.funds).get(fund.isin);
  const updateKey = `${props.range}${market ? " market" : ""}`;
  const { value, price } = fundPageLines(props.model, fund, from, start, step.step);
  const gain =
    fund.latest === null || lastDate === undefined
      ? null
      : periodGain(
          { ...window, lead: value.lead },
          { dates, values: lineValues, invested: lineInvested },
          { date: lastDate, gain: fund.latest.gain },
        );
  return framed(
    <section aria-labelledby="fund-value-heading" class="dash portfolio-dashboard fund-page">
      <FundValueCard
        fund={fund}
        lastDate={lastDate}
        inProgress={props.model.now?.headline.inProgress === true}
        color={color}
      />
      <div class="cell-8 portfolio-trend">
        <LineChart
          id="fund-chart"
          inspectionTooltip
          fillHeight
          updateKey={updateKey}
          title="Performance"
          rings="always"
          note={`Fund value against net invested.${step.note}`}
          range={{
            value: props.range,
            options: availableRanges(props.model.dates, priced),
            onChange: props.onRangeChange,
          }}
          periodFigures={gain !== null && lastDate !== undefined && <PeriodGainLine gain={gain} end={lastDate} />}
          closeUp={isWeeks(props.range)}
          {...step.chartProps}
          description="Two lines over time for this fund: its value, and the cash invested in it, dashed."
          series={value.series}
          curves={value.curves}
          estimatedIntervals={value.paths}
          estimateObservations={value.observations}
          idleAt={idle.at}
          idleReading={idle.reading}
          fillFirst
          formatTime={namesDays(props.range) ? dayLabel : monthLabel}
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
          updateKey={updateKey}
          title="Value per share"
          {...(restartNote === undefined ? {} : { subtitle: restartNote })}
          rings="always"
          revealsNoAmount
          {...(hasPrices
            ? {
                range: {
                  value: props.range,
                  options: availableRanges(props.model.dates, priced),
                  onChange: props.onRangeChange,
                },
              }
            : {})}
          note={`What one share was worth in euros on each saved statement: the fund's value over its shares. It moves only with the market, whatever you paid in or took out. A statement without a number of shares uses the nearest one that has it, as long as no money moved between them; otherwise it leaves a gap.${step.note}`}
          {...step.chartProps}
          description="One line over time for this fund: what one share was worth in euros, with gaps where the number of shares is not known."
          series={price.series}
          curves={price.curves}
          estimatedIntervals={price.paths}
          estimateObservations={price.observations}
          fillFirst
          formatTime={namesDays(props.range) ? dayLabel : monthLabel}
          nameObservation={(time) => (restartTimes.has(time) ? countChangeName(nameOf(time)) : nameOf(time))}
          formatValue={priceLabel}
          formatAxisValue={priceAxisLabel}
          emptyMessage="No saved statement gives this fund's number of shares yet, so there is no value per share to plot."
        />
      </div>
      <StatementHistory fund={fund} dates={dates} corrections={corrections} fix={fix} />
    </section>,
  );
}
