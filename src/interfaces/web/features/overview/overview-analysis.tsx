import type { JSX } from "preact";
import { type ChartRange, namesDays } from "./model/chart/chart-range";
import { LineChart } from "../../presentation/charts/line-chart";
import { dayLabel, euroLabel, euroAxisLabel, monthLabel, modelObservationName } from "./model/chart/chart-data";
import type { Granularity } from "./model/chart/chart-points";
import { type dashboardFor, fundSeriesFor } from "./model/dashboard-data";
import type { OverviewModel } from "./model/overview-model";
import { wholeFundLines } from "./model/chart/fund-lines";
import { drawnCurves } from "./model/chart/step-points";
import { memoizeLast } from "../../shared/memo";
import type { ReturnsYear } from "./model/returns-grid";
import { FundLegend } from "./fund-legend";
import { MonthlyChangeCard } from "./monthly-change-card";
import { ReturnsCard } from "./returns-card";

const wholeLinesFor = memoizeLast((model: OverviewModel) => wholeFundLines(model));

/** What Value of each fund shows in a range and a step, and the curves it is drawn from. */
const fundChartFor = memoizeLast((model: OverviewModel, range: ChartRange, step: Granularity) => {
  const whole = wholeLinesFor(model);
  const series = fundSeriesFor(model, range, step, whole);
  return { series, curves: drawnCurves(whole, series, step) };
});

/**
 * Value of each fund is drawn to this card height beside Month on month gain, which is never taller than this with
 * its panel closed (684 to 744 pixels measured from 800 to 1920 wide). The monthly card takes the row's height and gives
 * the difference to its bars, which hand it back when a panel closes, so the two end together; an opened panel grows
 * the row for both.
 */
const FUND_CHART_CARD_HEIGHT = 750;

export function AnalysisSection(props: {
  readonly model: OverviewModel;
  readonly range: ChartRange;
  readonly bars: ReturnType<typeof dashboardFor>["bars"];
  /** What one point of Value of each fund stands for, as on Performance. */
  readonly step: Granularity;
  /** Every day with a statement or a published price carries a ring, as on Performance. */
  readonly marksDays: boolean;
  readonly years: readonly ReturnsYear[];
}): JSX.Element {
  const { bars, years } = props;
  const { series, curves } = fundChartFor(props.model, props.range, props.step);
  return (
    <section class="cell-12 dashboard-analysis" aria-label="Trends">
      <div class="dash analysis-grid">
        <MonthlyChangeCard model={props.model} range={props.range} bars={bars} />

        <div class="cell-6">
          <LineChart
            id="funds-chart"
            fillHeight
            matchHeight={FUND_CHART_CARD_HEIGHT}
            updateKey={`${props.range} ${props.step}`}
            title="Value of each fund"
            description="One solid line per fund showing its value over time, and a faint dotted line in the same color for the money invested in it. A fund that was not held leaves a gap."
            series={series}
            curves={curves}
            marksDays={props.marksDays}
            rings="always"
            zeroFloor
            inspectionTooltip="line"
            figures={({ picked }) => <FundLegend funds={props.model.funds} picked={picked} />}
            linesNote="Dotted line: net invested. A gap in a line means the fund was not held that month. With funds picked, the scale fits those funds and may not start at zero."
            formatTime={namesDays(props.range) ? dayLabel : monthLabel}
            nameObservation={modelObservationName(props.model)}
            formatValue={euroLabel}
            formatAxisValue={euroAxisLabel}
            showInspectionDetails={false}
            emptyMessage="No fund has a value to plot yet."
          />
        </div>

        {years.length > 0 && <ReturnsCard years={years} />}
      </div>
    </section>
  );
}
