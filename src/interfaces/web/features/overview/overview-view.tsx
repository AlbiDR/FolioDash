import type { JSX } from "preact";
import { shownIsin } from "../../../../core/values/isin";
import { useRef, useState } from "preact/hooks";
import { usePageSettled } from "../../shared/motion/page/page-settled";
import { type IsoDate, monthSerial } from "../../../../core/values/iso-date";
import { reportingMonths } from "../../../../core/statements/statement-labels";
import { availableRanges, type ChartRange } from "./model/chart/chart-range";
import { usePointStep } from "./use-point-step";
import { PageNav } from "../../shared/ui/page-nav";
import { NO_MARKERS, dashboardFor } from "./model/dashboard-data";
import type { CheckpointMarker } from "../../../../core/portfolio/checkpoints";
import { LineChart } from "../../presentation/charts/line-chart";
import { Icon } from "../../shared/ui/icons";
import { euroLabel, euroAxisLabel, monthLabel, observationName } from "./model/chart/chart-data";
import type { OverviewKpi, OverviewModel } from "./model/overview-model";
import { portfolioAttention, type AttentionItem } from "./model/attention";
import { returnsYears } from "./model/returns-grid";
import { type HoldingsSort, sortHoldings } from "./model/holdings-sort";
import { AnalysisSection } from "./overview-analysis";
import { AboutDataCard } from "./about-data-card";
import { PortfolioValueCard } from "./cards/portfolio-value-card";
import { HoldingsCard } from "./overview-holdings";
import "./portfolio-feedback.css";
import { ShowWhen } from "../../shared/ui/show-when";
import { ScreenIntro } from "../../presentation/screen-intro";
import { RowLink } from "../../shared/controls/row-link";
import { Notice } from "../../shared/controls/notice";
import { Card } from "../../shared/controls/cards/card";
import { ButtonLink } from "../../shared/controls/actions/button-link";

/** What may need attention, most urgent first: each comes and goes in its own place. */
const ATTENTION: readonly AttentionItem["id"][] = ["pending-change", "statement-due"];

/**
 * The dashboard: every widget reads from one model and one time range, and
 * nothing here calculates a financial result. The grid shows value, trend,
 * period results, allocation, monthly pattern and holdings at once.
 */
export function OverviewView(props: {
  readonly model: OverviewModel;
  readonly range: ChartRange;
  readonly onRangeChange: (range: ChartRange) => void;
  /** Value-only observations drawn on the performance chart. Never part of the statements' figures. */ readonly checkpoints?: readonly CheckpointMarker[];
  /** Today's date, so the Portfolio can ask for the next statement when it is due. */ readonly today?: IsoDate;
  /** True while a history change has an unconfirmed outcome. */ readonly pendingChange?: boolean;
}): JSX.Element {
  // The analysis and the facts lie below the first screen: a page change is not kept waiting for them.
  const settled = usePageSettled();
  const [fundQuery, setFundQuery] = useState("");
  const [holdingsSort, setHoldingsSort] = useState<HoldingsSort | null>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  function clearSearch(): void {
    setFundQuery("");
    searchInput.current?.focus({ preventScroll: true });
  }
  const { dates, funds, totals, kpis, months, headline } = props.model;
  const step = usePointStep(dates, props.range);
  const latestTotal = totals[totals.length - 1];
  const lastDate = dates[dates.length - 1];

  if (dates.length === 0 || latestTotal === undefined || lastDate === undefined) {
    return (
      <section aria-labelledby="overview-heading" class="screen">
        <Card class="empty-portfolio">
          <h2 id="overview-heading" class="empty-title">
            Your portfolio starts with one statement
          </h2>
          <p>
            Import your latest bank statement, or bring your existing history. You check the dates, opening amounts and
            money movements before anything is saved.
          </p>
          <ButtonLink level="primary" href="#import">
            Add your first statement <Icon name="chevron" size={16} />
          </ButtonLink>
          <p class="hint">Your figures appear here after your first confirmed import.</p>
          <RowLink href="#checkpoints">Record a value-only checkpoint instead</RowLink>
        </Card>
      </section>
    );
  }

  const kpi = (label: string): OverviewKpi | undefined => kpis.find((entry) => entry.label === label);
  const gain = kpi("Current gain");
  const markers = props.checkpoints ?? NO_MARKERS;
  const d = dashboardFor(props.model, props.range, markers, step.points);
  const { held, bars } = d;
  const query = fundQuery.trim().toLocaleLowerCase("en");
  const listedFunds = sortHoldings(
    [...d.held, ...d.closed].filter((fund) =>
      `${fund.name} ${shownIsin(fund.isin) ?? ""}`.toLocaleLowerCase("en").includes(query),
    ),
    holdingsSort,
  );
  const attention =
    props.today === undefined
      ? []
      : portfolioAttention({
          source: props.model.source,
          lastStatement: lastDate,
          today: props.today,
          pendingChange: props.pendingChange === true,
        });
  // Membership is decided across every statement, so it is looked up by date rather than recomputed for the rows.
  const serials = reportingMonths(dates);
  const reported = new Map(dates.map((date, index) => [date, serials[index] ?? monthSerial(date)]));
  const lastMonth = months.at(-1);
  const years = returnsYears({
    reportingMonths: months.map((month) => reported.get(month.date) ?? monthSerial(month.date)),
    changes: months.map((month) => month.monthlyGainPercent),
    totals: props.model.yearTotals,
    pending:
      props.model.headline.inProgress && lastMonth !== undefined
        ? (reported.get(lastMonth.date) ?? monthSerial(lastMonth.date))
        : null,
    currentYear: props.today === undefined ? null : Math.floor(monthSerial(props.today) / 12),
  });

  return (
    <section aria-labelledby="overview-heading" class="dash portfolio-dashboard">
      <ScreenIntro>Your funds, what they are worth and how they have moved.</ScreenIntro>
      <ShowWhen value={attention} class="portfolio-attention cell-12">
        <section class="attention" aria-label="Needs attention">
          {ATTENTION.map((id) => (
            <ShowWhen key={id} value={attention.find((item) => item.id === id)}>
              {(item) => (
                <Notice tone={id === "pending-change" ? "unknown" : "warning"} role="status">
                  <p>
                    {item.message} <a href={item.href}>{item.action}</a>
                  </p>
                </Notice>
              )}
            </ShowWhen>
          ))}
        </section>
      </ShowWhen>
      <PortfolioValueCard
        lastDate={lastDate}
        value={latestTotal.value}
        invested={latestTotal.invested}
        gain={gain}
        headline={headline}
        fundCount={held.length}
      />
      <PageNav
        whole={settled}
        items={[
          { id: "total-chart-title", label: "Performance" },
          { id: "holdings-heading", label: "Holdings" },
          { id: "monthly-change-title", label: "Trends" },
        ]}
      />

      <div class="cell-8 portfolio-trend">
        <LineChart
          id="total-chart"
          inspectionTooltip
          fillHeight
          updateKey={props.range}
          title="Performance"
          rings="always"
          note={`Portfolio value against net invested.${
            step.points === undefined || step.points === "day"
              ? ""
              : ` Each point is the last statement of a ${step.points}.`
          }`}
          range={{ value: props.range, options: availableRanges(props.model.dates), onChange: props.onRangeChange }}
          {...step.chartProps(d.buckets)}
          description="Two lines over time: the value of all funds, and the cash invested in them, dashed."
          series={d.totalSeries}
          estimatedIntervals={d.estimatedIntervals}
          estimateObservations={d.estimateObservations}
          fillFirst
          formatTime={monthLabel}
          nameObservation={observationName(
            props.model.dates,
            props.model.labels,
            markers.map((marker) => marker.date),
          )}
          formatValue={euroLabel}
          formatAxisValue={euroAxisLabel}
          emptyMessage="There is nothing to plot yet."
        />
      </div>

      <HoldingsCard
        funds={funds}
        dates={dates}
        held={held}
        listedFunds={listedFunds}
        query={query}
        fundQuery={fundQuery}
        setFundQuery={setFundQuery}
        holdingsSort={holdingsSort}
        setHoldingsSort={setHoldingsSort}
        searchInput={searchInput}
        clearSearch={clearSearch}
      />

      {settled && (
        <>
          <AnalysisSection
            model={props.model}
            range={props.range}
            bars={bars}
            fundSeries={d.fundSeries}
            years={years}
          />

          <AboutDataCard
            dates={props.model.dates}
            monthCount={props.model.months.length}
            fundCount={props.model.funds.length}
            kpis={kpis}
          />
        </>
      )}
    </section>
  );
}
