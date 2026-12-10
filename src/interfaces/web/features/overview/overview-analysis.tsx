import type { JSX } from "preact";
import type { ChartRange } from "./model/chart/chart-range";
import { LineChart } from "../../presentation/charts/line-chart";
import { euroLabel, euroAxisLabel, monthLabel, observationName } from "./model/chart/chart-data";
import type { dashboardFor } from "./model/dashboard-data";
import type { OverviewModel } from "./model/overview-model";
import type { ReturnsGrid } from "./model/returns-grid";
import { FundLegend } from "./fund-legend";
import { MonthlyChangeCard } from "./monthly-change-card";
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
    <section class="cell-12 dashboard-analysis" aria-label="Trends">
      <div class="dash analysis-grid">
        <MonthlyChangeCard model={props.model} range={props.range} bars={bars} />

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
