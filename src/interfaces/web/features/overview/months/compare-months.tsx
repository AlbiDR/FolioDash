import type { JSX } from "preact";
import { useLayoutEffect, useRef } from "preact/hooks";
import { Amount, usePrivacy } from "../../../presentation/privacy/privacy";
import { CardDialog } from "../../../shared/controls/dialog/card-dialog";
import type { OverviewModel } from "../model/overview-model";
import { historyRow } from "../model/history/history-row";
import { Percent, Signed } from "../../../presentation/figures/signed-figures";
import { columnClass } from "../model/month-columns";
import {
  MONTH_GAIN,
  ROW_NAMES,
  ROW_TOTAL_GAIN,
  ROW_VALUE,
  YEAR_GAIN,
  YEAR_TO_DATE_GAIN,
} from "../../../presentation/figures/gain-names";
import { LengthStages } from "../../../shared/ui/words/length-stages";
import { MarksLegend, cellMark, growthMarks } from "./months-marks";
import { ColumnSelection } from "./column-selection";
import { StatementHeading } from "./months-parts";
import { oneLeader } from "./one-leader";
import { Card } from "../../../shared/controls/cards/card";

/**
 * Compare all months: the portfolio's growth table and the funds' value table in one card, their columns shared so they
 * scroll as one, opened on the newest statement. The statement chosen in the picker is tinted and ringed in both.
 */
export function CompareMonths(props: { readonly model: OverviewModel; readonly index: number }): JSX.Element {
  const { funds, months } = props.model;
  const { index } = props;
  const dates = months.map((month) => month.date);
  // Year rules follow the month each column reports, so an early export closing December stays in its year.
  const periods = months.map((month) => month.period);
  const observationIndexes = new Map(props.model.dates.map((date, position) => [date, position]));
  const observationAt = (date: (typeof dates)[number]): number => observationIndexes.get(date) ?? -1;
  const labels = dates.map((date) => props.model.labels[observationAt(date)]);
  const anySold = funds.some((fund) => fund.actions?.includes("Close") === true);
  const amountsHidden = usePrivacy();
  const latestInProgress = props.model.headline.inProgress;
  const totalsScroll = useRef<HTMLDivElement>(null);
  const fundsScroll = useRef<HTMLDivElement>(null);
  // The newest statement is the one most often wanted, and it is the last column: open on it, as the sheet's last column is.
  // Layout can still settle after the first paint (fonts, scrollbars, a window resize), so keep following the end until the person scrolls.
  const followNewest = useRef(true);
  const leading = useRef(oneLeader()).current;
  useLayoutEffect(() => {
    const regions = [totalsScroll.current, fundsScroll.current].filter(
      (region): region is HTMLDivElement => region !== null,
    );
    followNewest.current = true;
    const toEnd = (): void => {
      if (followNewest.current) for (const region of regions) region.scrollLeft = region.scrollWidth;
    };
    // The table under the hand leads: only it comes to rest on whole months. The other follows it by script, and resting
    // points of its own would pull against that.
    const lead = (event: Event): void => {
      followNewest.current = false;
      leading.take(event.currentTarget as HTMLDivElement);
      for (const region of regions) region.toggleAttribute("data-leading", region === event.currentTarget);
    };
    toEnd();
    const observer = new ResizeObserver(toEnd);
    for (const region of regions) {
      observer.observe(region);
      const table = region.querySelector("table");
      if (table !== null) observer.observe(table);
      for (const type of ["wheel", "touchstart", "pointerdown", "keydown"])
        region.addEventListener(type, lead, { passive: true });
    }
    return () => {
      observer.disconnect();
      for (const region of regions)
        for (const type of ["wheel", "touchstart", "pointerdown", "keydown"]) region.removeEventListener(type, lead);
    };
  }, [dates.length]);
  /**
   * Both tables share the same statement columns, so they scroll as one. They can differ in width by a few pixels
   * (number widths vary with the font), so a table at its end sends the other to its own end rather than to a
   * position that may fall short of it. Only one leads at a time (one-leader.ts), so they never push each other.
   */
  const follow =
    (other: { readonly current: HTMLDivElement | null }) =>
    (event: Event): void => {
      const source = event.currentTarget as HTMLDivElement;
      const target = other.current;
      if (target === null || !leading.leads(source, event.timeStamp)) return;
      // Without a hand on it the table that follows may still have the resting points of its last turn.
      target.removeAttribute("data-leading");
      const atEnd = source.scrollLeft >= source.scrollWidth - source.clientWidth - 1;
      const position = atEnd ? Math.max(0, target.scrollWidth - target.clientWidth) : source.scrollLeft;
      leading.put(target, position);
    };
  return (
    <Card
      as="section"
      class="month-matrices"
      title="Compare all months"
      titleId="month-comparison-heading"
      subtitle="Scroll inside either table: they move together and open on the newest statement. The statement chosen in the picker is tinted."
    >
      <div class="matrix-block">
        <div
          ref={totalsScroll}
          onScroll={follow(fundsScroll)}
          class="table-scroll flat"
          role="region"
          aria-label="Portfolio totals by month"
          tabIndex={0}
        >
          <table class="matrix totals">
            <thead>
              <tr>
                <th scope="col" class="matrix-label">
                  Portfolio
                </th>
                <th scope="col" class="matrix-measure">
                  Measure
                </th>
                {dates.map((date, position) => (
                  <th key={date} scope="col" class={columnClass(periods, position, index)}>
                    <StatementHeading label={labels[position]} date={date} />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr class="matrix-first matrix-headline">
                <th scope="row" class="matrix-label">
                  <LengthStages words={ROW_VALUE} beside={ROW_NAMES} />
                </th>
                <th scope="row" class="matrix-measure">
                  Currency
                </th>
                {months.map((month, position) => (
                  <td key={month.date} class={columnClass(periods, position, index)}>
                    <Amount cents={month.value} />
                  </td>
                ))}
              </tr>
              {(
                [
                  [ROW_TOTAL_GAIN, "gain", "gainPercent"],
                  [MONTH_GAIN, "monthlyGain", "monthlyGainPercent"],
                  [YEAR_TO_DATE_GAIN, "yearToDateGain", "yearToDatePercent"],
                  [YEAR_GAIN, "yearOverYearGain", "yearOverYearPercent"],
                ] as const
              ).flatMap(([label, amountKey, percentKey]) => {
                const marks = growthMarks(months, amountKey, percentKey, {
                  amountsHidden,
                  latestInProgress,
                });
                return [
                  <tr key={`${amountKey}-currency`} class="matrix-first">
                    <th scope="row" rowSpan={2} class="matrix-label">
                      <LengthStages words={label} beside={ROW_NAMES} />
                    </th>
                    <th scope="row" class="matrix-measure">
                      Currency
                    </th>
                    {months.map((month, position) => {
                      const { cls, text } = cellMark(marks.amount, position, "amount");
                      return (
                        <td key={month.date} class={`${columnClass(periods, position, index)}${cls}`}>
                          <span class="matrix-figure">
                            <Signed cents={month[amountKey]} />
                          </span>
                          {text}
                        </td>
                      );
                    })}
                  </tr>,
                  <tr key={`${amountKey}-percent`}>
                    <th scope="row" class="matrix-measure">
                      Percentage
                    </th>
                    {months.map((month, position) => {
                      const { cls, text } = cellMark(marks.percent, position, "percent");
                      return (
                        <td key={month.date} class={`${columnClass(periods, position, index)}${cls}`}>
                          <span class="matrix-figure">
                            <Percent ratio={month[percentKey]} signed />
                          </span>
                          {text}
                        </td>
                      );
                    })}
                  </tr>,
                ];
              })}
            </tbody>
          </table>
          <ColumnSelection region={totalsScroll} choice={String(index)} />
        </div>
      </div>
      <div class="matrix-block">
        <div
          ref={fundsScroll}
          onScroll={follow(totalsScroll)}
          class="table-scroll flat"
          role="region"
          aria-label="Fund history by month"
          tabIndex={0}
        >
          <table class="matrix">
            <thead>
              <tr>
                <th scope="col" class="matrix-label">
                  Fund
                </th>
                <th scope="col" class="matrix-measure">
                  Measure
                </th>
                {dates.map((date, position) => (
                  <th key={date} scope="col" class={columnClass(periods, position, index)}>
                    <StatementHeading label={labels[position]} date={date} />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {funds.flatMap((fund) => [
                <tr key={`${fund.isin}-value`} class="matrix-first">
                  <th scope="row" rowSpan={2} class="matrix-label">
                    {fund.name}
                  </th>
                  <th scope="row" class="matrix-measure">
                    Value
                  </th>
                  {dates.map((date, position) => (
                    <td key={date} class={columnClass(periods, position, index)}>
                      <Amount cents={fund.values[observationAt(date)] ?? null} />
                    </td>
                  ))}
                </tr>,
                <tr key={`${fund.isin}-net`} class="matrix-secondary">
                  <th scope="row" class="matrix-measure">
                    Net invested
                  </th>
                  {dates.map((date, position) => (
                    <td key={date} class={columnClass(periods, position, index)}>
                      <Amount cents={historyRow(fund, date, observationAt(date)).netInvested} />
                    </td>
                  ))}
                </tr>,
              ])}
            </tbody>
          </table>
          <ColumnSelection region={fundsScroll} choice={String(index)} />
        </div>
      </div>
      {anySold && (
        <p class="footnote">
          Sold funds still count in Net invested and Total gain, with what they gained or lost. That is why the funds
          here do not add up to the Net invested above.
        </p>
      )}
      <p class="footnote">
        {anySold
          ? "A dash means that nothing was held, or that the figure cannot be calculated from the statements recorded."
          : "A dash means the figure cannot be calculated from the statements recorded."}{" "}
        Averages are not shown yet.
      </p>
      <CardDialog summary="How the marks work">
        <MarksLegend latestInProgress={latestInProgress} />
      </CardDialog>
    </Card>
  );
}
