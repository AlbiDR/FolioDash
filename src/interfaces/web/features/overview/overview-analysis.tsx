import type { JSX } from "preact";
import type { ChartRange } from "./model/chart/chart-range";
import { LineChart } from "../../presentation/charts/line-chart";
import { MonthlyBars } from "../../presentation/charts/monthly-bars";
import { euroLabel, euroAxisLabel, monthLabel, observationName } from "./model/chart/chart-data";
import type { dashboardFor } from "./model/dashboard-data";
import type { OverviewModel } from "./model/overview-model";
import type { ReturnsGrid } from "./model/returns-grid";
import { FundLegend } from "./fund-legend";
import { ReturnsCard } from "./overview-cards";

export function AnalysisSection(props: {
  readonly model: OverviewModel;
  readonly range: ChartRange;
  readonly bars: ReturnType<typeof dashboardFor>["bars"];
  readonly fundSeries: ReturnType<typeof dashboardFor>["fundSeries"];
  readonly grid: ReturnsGrid;
}): JSX.Element {
  const { bars, grid } = props;
  return (
    <section class="cell-12 dashboard-analysis" aria-labelledby="portfolio-analysis">
      <h2 id="portfolio-analysis" class="card-title" tabIndex={-1}>
        Trends and comparisons
      </h2>
      <p class="card-subtitle">Monthly movement, fund performance and the data behind your portfolio.</p>
      <div class="dash analysis-grid">
        <div class="card cell-6 monthly-card">
          <h3 class="card-title">Monthly change in gain</h3>
          <p class="card-subtitle">How much your gain changed each month. Hover or tap a bar to read it.</p>
          <MonthlyBars
            id="monthly-bars"
            title="Change in gain"
            valueLabel="Change"
            description="Bars for the change in gain each month: above the line is a gain, below is a loss."
            bars={bars}
            updateKey={props.range}
            formatValue={euroLabel}
            fillHeight
          />
          <p class="footnote">A month has no bar when there is no statement from the month before it.</p>
        </div>

        <div class="cell-6">
          <LineChart
            id="funds-chart"
            updateKey={props.range}
            title="Value of each fund"
            description="One solid line per fund showing its value over time, and a faint dotted line in the same colour for the money invested in it. A fund that was not held leaves a gap."
            series={props.fundSeries}
            zeroFloor
            figures={({ highlight }) => <FundLegend funds={props.model.funds} highlight={highlight} />}
            highlightNote="Dotted line: net invested. A gap in a line means the fund was not held that month."
            formatTime={monthLabel}
            nameObservation={observationName(props.model.dates, props.model.labels)}
            formatValue={euroLabel}
            formatAxisValue={euroAxisLabel}
            showInspectionDetails={false}
            emptyMessage="No fund has a value to plot yet."
          />
        </div>

        {grid.rows.length >= 2 && <ReturnsCard grid={grid} estimated={props.model.estimated} />}
      </div>
    </section>
  );
}
