import type { JSX } from "preact";
import type { IsoDate } from "../../../../../core/values/iso-date";
import { MONTH_GAIN, ROW_TOTAL_GAIN, YEAR_GAIN, YEAR_TO_DATE_GAIN } from "../../../presentation/figures/gain-names";
import { Percent, Signed } from "../../../presentation/figures/signed-figures";
import { Amount } from "../../../presentation/privacy/privacy";
import { reportHref } from "../../../presentation/links/report-link";
import { ListRow } from "../../../shared/controls/rows/list-row";
import { LengthStages, type StagedWords } from "../../../shared/ui/words/length-stages";
import { largestMoves } from "../model/reports/largest-moves";
import type { MonthOrder } from "../model/reports/month-funds";
import { monthKind } from "../model/reports/month-kind";
import type { ReportFigure, ReportRow } from "../model/reports/report-list";
import type { OverviewFund } from "../model/overview-model";
import { LargestMoves } from "./largest-moves";
import { monthName, monthStages } from "./month-words";
import { type FigureMarks, Marked } from "./report-marks";

/** The gains of a month from the closest outward: the month itself, its year, twelve months, everything. */
export const FIGURE_NAMES: Readonly<Record<ReportFigure, readonly [string, string, string]>> = {
  month: MONTH_GAIN,
  yearToDate: YEAR_TO_DATE_GAIN,
  year: YEAR_GAIN,
  total: ROW_TOTAL_GAIN,
};
/** The names without "gain", for a place that already says so. */
export const figureWords = (figure: ReportFigure): StagedWords => {
  const [, name, short] = FIGURE_NAMES[figure];
  return [name, short];
};

const WIDEST_MONTH: readonly StagedWords[] = [["September", "Sep"]];
const WIDEST_DATED: readonly StagedWords[] = [["September 0000", "Sep 0000", "Sep 00"]];

const nameStages = (period: IsoDate): StagedWords => {
  const name = monthName(period);
  return [name, name.slice(0, 3)];
};

/** One month of the list: the whole row opens its report. */
export function ReportListRow(props: {
  readonly row: ReportRow;
  readonly position: number;
  readonly figures: readonly ReportFigure[];
  readonly chosen: ReportFigure;
  readonly marks: Readonly<Partial<Record<ReportFigure, FigureMarks>>>;
  /** Whose value it is, in full. */
  readonly valueName: string;
  /** The funds the largest moves are named from; absent for one fund, which is its own only mover. */
  readonly funds?: readonly OverviewFund[] | undefined;
  /** A list in another order than the calendar's names the year of every month. */
  readonly order: MonthOrder;
}): JSX.Element {
  const { row, position, figures, chosen, funds, order } = props;
  const { month, value, gains, open } = row;
  const dated = order !== "";
  return (
    <ListRow
      class={open ? "report-row report-row-open" : "report-row"}
      data-month={month.period.slice(0, 7)}
      href={reportHref(month.period)}
      title={
        <>
          <LengthStages
            words={dated ? monthStages(month.period) : nameStages(month.period)}
            beside={dated ? WIDEST_DATED : WIDEST_MONTH}
          />
          <span class="visually-hidden">
            {!dated && ` ${month.period.slice(0, 4)}`}
            {open && ", month in progress"}
          </span>
        </>
      }
      detail={monthKind(month)}
      figure={
        <>
          <span class="visually-hidden">{props.valueName} </span>
          <Amount cents={value} />
        </>
      }
      columns={
        <>
          <span class="report-row-name" aria-hidden="true">
            <LengthStages words={figureWords(chosen)} beside={figures.map(figureWords)} />
          </span>
          {figures.map((figure) => {
            const gain = gains[figure] ?? { cents: null, ratio: null };
            const marks = props.marks[figure];
            return (
              <span
                key={figure}
                class="report-row-gain"
                data-figure={figure}
                data-chosen={figure === chosen ? "" : undefined}
              >
                <span class="visually-hidden">{FIGURE_NAMES[figure][0]} </span>
                <span class="figure-pair">
                  {marks === undefined ? null : (
                    <>
                      <Marked marks={marks.amount} position={position}>
                        <Signed cents={gain.cents} />
                      </Marked>
                      {gain.cents !== null && (
                        <Marked marks={marks.percent} position={position}>
                          <Percent ratio={gain.ratio} signed />
                        </Marked>
                      )}
                    </>
                  )}
                </span>
              </span>
            );
          })}
          {funds !== undefined && largestMoves(month).amount !== null && (
            <span class="report-row-funds" data-figure="funds">
              <LargestMoves month={month} funds={funds} order={order} />
            </span>
          )}
        </>
      }
    />
  );
}
