import type { JSX } from "preact";
import { useRef, useState } from "preact/hooks";
import { formatDateLong, formatMonthShort, formatMonthYear, type IsoDate } from "../../../../core/values/iso-date";
import { availableRanges, type ChartRange } from "./model/chart/chart-range";
import {
  GRANULARITIES,
  type Granularity,
  autoGranularity,
  hasSeveralPerMonth,
  pageTarget,
} from "./model/chart/chart-points";
import { useChartChoice } from "../../presentation/charts/choices/chart-choices";
import { PointsControl } from "./points-control";
import { RangeSelector } from "../../shared/ui/range-selector";
import { PageNav } from "../../shared/ui/page-nav";
import { type MonthMetric, NO_MARKERS, dashboardFor } from "./model/dashboard-data";
import type { CheckpointMarker } from "../../../../core/portfolio/checkpoints";
import { LineChart } from "../../presentation/charts/line-chart";
import { Amount } from "../../presentation/privacy/privacy";
import { Icon } from "../../shared/ui/icons";
import { euroLabel, euroAxisLabel, monthLabel, observationDetail, observationLabel } from "./model/chart/chart-data";
import { type OverviewKpi, type OverviewModel, statementLabelsByDate } from "./model/overview-model";
import { Pill, Signed } from "./parts";
import { portfolioAttention } from "./model/attention";
import { returnsGrid } from "./model/returns-grid";
import { type HoldingsSort, sortHoldings } from "./model/holdings-sort";
import { AnalysisSection } from "./overview-analysis";
import { Glossary, MoversCard, StatCard, AllocationCard } from "./overview-cards";
import { HoldingsCard } from "./overview-holdings";
import "./portfolio-feedback.css";
import "./styles/portfolio-polish.css";
import { Presence } from "../../shared/ui/presence";

const STATS: readonly {
  readonly label: string;
  readonly metric: MonthMetric;
  readonly caption: string;
  readonly unavailable: string;
}[] = [
  {
    label: "Past month",
    metric: "monthlyGain",
    caption: "Change over the past month.",
    unavailable: "No statement within seven days of the opening date.",
  },
  {
    label: "Year to date",
    metric: "yearToDateGain",
    caption: "Change since last December's close.",
    unavailable: "Needs last December's close or a January statement.",
  },
  {
    label: "Year on year",
    metric: "yearOverYearGain",
    caption: "Change since the same month's close last year.",
    unavailable: "Needs a close from the same month last year.",
  },
];

/** A day and short month for the headline, such as `28 Sep`. */
function shortDay(date: IsoDate): string {
  return `${String(Number(date.slice(8, 10)))} ${formatMonthShort(date).slice(0, 3)}`;
}

/**
 * The dashboard: every widget reads from one model and one time range, and
 * nothing here calculates a financial result. The grid shows value, trend,
 * period results, allocation, monthly pattern, fund ranking and holdings at once.
 */
const POINT_CHOICES: readonly (Granularity | "auto")[] = ["auto", ...GRANULARITIES.map((option) => option.id)];

export function OverviewView(props: {
  readonly model: OverviewModel;
  readonly range: ChartRange;
  readonly onRangeChange: (range: ChartRange) => void;
  /** Value-only observations drawn on the performance chart. Never part of the statements' figures. */ readonly checkpoints?: readonly CheckpointMarker[];
  /** Today's date, so the Portfolio can ask for the next statement when it is due. */ readonly today?: IsoDate;
  /** True while a history change has an unconfirmed outcome. */ readonly pendingChange?: boolean;
}): JSX.Element {
  const [fundQuery, setFundQuery] = useState("");
  // A chosen step lasts for the session, across periods and pages; until one is chosen each period has its own.
  const [pointsChoice, setPointsChoice] = useChartChoice<Granularity | "auto">("points", POINT_CHOICES, "auto");
  const [holdingsSort, setHoldingsSort] = useState<HoldingsSort | null>(null);
  const [closedOpen, setClosedOpen] = useState(true);
  const searchInput = useRef<HTMLInputElement>(null);
  function clearSearch(): void {
    setFundQuery("");
    searchInput.current?.focus({ preventScroll: true });
  }
  const { dates, funds, totals, kpis, months, headline } = props.model;
  const latestTotal = totals[totals.length - 1];
  const lastDate = dates[dates.length - 1];

  if (dates.length === 0 || latestTotal === undefined || lastDate === undefined) {
    return (
      <section aria-labelledby="overview-heading" class="screen">
        <div class="card empty-portfolio">
          <h2 id="overview-heading" class="empty-title">
            Your portfolio starts with one statement
          </h2>
          <p>
            Import your latest bank statement, or bring your existing history. You check the dates, opening amounts and
            money movements before anything is saved.
          </p>
          <a class="primary link-button" href="#import">
            Add your first statement <Icon name="chevron" size={18} />
          </a>
          <p class="hint">Your figures appear here after your first confirmed import.</p>
          <a class="row-link plain" href="#checkpoints">
            <span>Record a value-only checkpoint instead</span>
            <Icon name="chevron" size={18} />
          </a>
        </div>
      </section>
    );
  }

  const kpi = (label: string): OverviewKpi | undefined => kpis.find((entry) => entry.label === label);
  const gain = kpi("Current gain");
  const markers = props.checkpoints ?? NO_MARKERS;
  const severalPerMonth = hasSeveralPerMonth(dates);
  const points = severalPerMonth ? (pointsChoice === "auto" ? autoGranularity(props.range) : pointsChoice) : undefined;
  const d = dashboardFor(props.model, props.range, markers, points);
  const { held, slices, ranking, bars } = d;
  const query = fundQuery.trim().toLocaleLowerCase("en");
  const listedFunds = sortHoldings(
    [...d.held, ...d.closed].filter((fund) => `${fund.name} ${fund.isin}`.toLocaleLowerCase("en").includes(query)),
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
  const labels = statementLabelsByDate(props.model);
  const grid = returnsGrid(
    months.map((month) => month.date),
    months.map((month) => labels.get(month.date)),
    months.map((month) => month.monthlyGainPercent),
  );

  return (
    <section aria-labelledby="overview-heading" class="dash portfolio-dashboard">
      <div class="card hero cell-4">
        <div class="hero-header">
          <h2 id="overview-heading" class="hero-context">
            As of {formatDateLong(lastDate)}
          </h2>
          <a class="hero-action" href="#import">
            <Icon name="import" size={18} /> Add statement
          </a>
        </div>
        <p class="hero-label">
          Total fund value <span class="hero-label-note">excluding account cash</span>
        </p>
        <p class="hero-value">
          <Amount cents={latestTotal.value} />
        </p>
        {headline.current !== null ? (
          <p class="hero-delta">
            <Signed cents={headline.current.gain} />
            {headline.current.percent !== null && <Pill ratio={headline.current.percent} signed />}
            <span class="hero-delta-label">
              {headline.inProgress
                ? `This month so far, ${shortDay(headline.current.date)}`
                : `Since last month’s close, ${shortDay(headline.current.since)}`}
            </span>
          </p>
        ) : (
          headline.missingClose !== null && (
            <p class="hero-delta">
              <span class="hero-delta-label">No close recorded for {formatMonthYear(headline.missingClose)}</span>
            </p>
          )
        )}
        {headline.previous !== null && (
          <p class="hero-delta hero-delta-previous">
            <Signed cents={headline.previous.gain} />
            {headline.previous.percent !== null && <Pill ratio={headline.previous.percent} signed />}
            <span class="hero-delta-label">Last month’s close, {shortDay(headline.previous.date)}</span>
          </p>
        )}
        <div class="hero-gain">
          <p class="hero-label">Total gain</p>
          <p class="hero-sub">
            {gain !== undefined && (
              <>
                <Signed cents={gain.amount} />
                <Pill ratio={gain.percent} signed />
              </>
            )}
          </p>
        </div>
        <dl class="facts">
          <div>
            <dt>Net invested</dt>
            <dd>
              <Amount cents={latestTotal.invested} />
            </dd>
          </div>
          <div>
            <dt>Funds held</dt>
            <dd>{held.length}</dd>
          </div>
        </dl>
      </div>

      <div class="cell-8 portfolio-trend">
        <LineChart
          id="total-chart"
          inspectionTooltip
          fillHeight
          updateKey={props.range}
          title="Performance"
          note={`Fund value against net invested. The chart period applies to this chart only; each change under Changes keeps its own window.${
            points === undefined || points === "day" ? "" : ` Each point is the last statement of a ${points}.`
          }`}
          controls={
            severalPerMonth ? (
              <div class="chart-control-stack">
                <RangeSelector
                  label="Chart time range (charts only)"
                  options={availableRanges(props.model.dates)}
                  value={props.range}
                  onChange={props.onRangeChange}
                />
                <PointsControl value={points ?? "day"} onChange={setPointsChoice} />
              </div>
            ) : (
              <RangeSelector
                label="Chart time range (charts only)"
                options={availableRanges(props.model.dates)}
                value={props.range}
                onChange={props.onRangeChange}
              />
            )
          }
          description="Two lines over time: the value of all funds, and the cash invested in them, dashed."
          series={d.totalSeries}
          estimatedIntervals={d.estimatedIntervals}
          estimateObservations={d.estimateObservations}
          fillFirst
          formatTime={monthLabel}
          formatObservation={observationLabel(
            props.model.dates,
            props.model.labels,
            markers.map((marker) => marker.date),
          )}
          formatObservationDetail={observationDetail(
            props.model.dates,
            props.model.labels,
            props.checkpoints?.map((entry) => entry.date),
          )}
          {...(points === undefined
            ? {}
            : {
                pageTarget: (time: number, direction: 1 | -1) => pageTarget(time, direction, points),
                ...(points === "day"
                  ? {}
                  : {
                      bucketNote: (time: number, show: (value: number) => string) => {
                        const bucket = d.buckets.get(time);
                        if (bucket === undefined) return null;
                        const count = `${String(bucket.count)} ${bucket.count === 1 ? "statement" : "statements"}`;
                        return bucket.count === 1
                          ? `${bucket.label}: ${count}, close ${show(bucket.close)}`
                          : `${bucket.label}: ${count}, lowest ${show(bucket.low)}, highest ${show(bucket.high)}, close ${show(bucket.close)}`;
                      },
                    }),
              })}
          formatValue={euroLabel}
          formatAxisValue={euroAxisLabel}
          axisUnit="EUR"
          emptyMessage="There is nothing to plot yet."
        />
      </div>

      <section class="card period-results cell-4" aria-labelledby="changes-heading">
        <h3 id="changes-heading" class="card-title">
          Changes
        </h3>
        {STATS.map((stat) => {
          const entry = kpi(stat.label);
          // In December, year on year and year to date both start from last December's close.
          const yearToDate = kpi("Year to date");
          const sameAs =
            stat.label === "Year on year" &&
            entry?.comparedWith != null &&
            entry.comparedWith === yearToDate?.comparedWith
              ? "Year to date"
              : undefined;
          return entry === undefined ? null : (
            <StatCard
              key={stat.label}
              kpi={entry}
              caption={stat.caption}
              unavailable={stat.unavailable}
              sameAs={sameAs}
            />
          );
        })}
        {props.model.estimated && <p class="footnote">Cash timing affects percentage estimates</p>}
      </section>
      <Presence show={attention.length > 0} class="cell-12">
        {attention.length > 0 && (
          <section class="attention" aria-label="Needs attention">
            {attention.map((item) => (
              <p key={item.id} class="notice notice-warning" role="status">
                {item.message} <a href={item.href}>{item.action}</a>
              </p>
            ))}
          </section>
        )}
      </Presence>
      <section class="portfolio-explore cell-12" aria-labelledby="portfolio-explore-heading">
        <h2 id="portfolio-explore-heading" class="visually-hidden">
          Explore your portfolio
        </h2>
        <div class="portfolio-explore-row">
          <PageNav
            items={[
              { id: "holdings-heading", label: "Holdings" },
              { id: "allocation-heading", label: "Allocation" },
              { id: "portfolio-analysis", label: "Trends and comparisons" },
            ]}
          />
          <span class="portfolio-links">
            <a class="portfolio-history-link" href="#months">
              <span>Month by month</span>
              <Icon name="chevron" size={18} />
            </a>
            <a class="portfolio-history-link" href="#checkpoints">
              <span>Checkpoints</span>
              <Icon name="chevron" size={18} />
            </a>
          </span>
        </div>
      </section>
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
        closedOpen={closedOpen}
        setClosedOpen={setClosedOpen}
        searchInput={searchInput}
        clearSearch={clearSearch}
        latestTotal={latestTotal}
        gain={gain}
        fundSeries={d.fundSeries}
        shownTimes={d.shownTimes}
        range={props.range}
      />

      <div class="cell-4 portfolio-rail">
        <AllocationCard slices={slices} />
        <MoversCard funds={held} />
      </div>

      <AnalysisSection
        model={props.model}
        range={props.range}
        bars={bars}
        fundSeries={d.fundSeries}
        ranking={ranking}
        grid={grid}
      />

      <Glossary kpis={kpis} />
    </section>
  );
}
