import type { ComponentChildren, JSX } from "preact";
import { usePageSettled } from "../../shared/motion/page/page-settled";
import { type IsoDate, monthSerial } from "../../../../core/values/iso-date";
import { availableRanges, type ChartRange, isWeeks, namesDays, pricedTo } from "./model/chart/chart-range";
import { chartLine, drawnCurves, wholeLines } from "./model/chart/step-points";
import { periodGain } from "./model/chart/period-gain";
import { PeriodGainLine } from "./period-gain-line";
import type { Granularity } from "./model/chart/chart-points";
import { memoizeLast } from "../../shared/memo";
import { usePointStep } from "./use-point-step";
import { PageNav } from "../../shared/ui/page-nav";
import { type Dashboard, NO_MARKERS, dashboardFor, portfolioLine } from "./model/dashboard-data";
import type { CheckpointMarker } from "../../../../core/portfolio/checkpoints";
import { LineChart } from "../../presentation/charts/line-chart";
import { ChartOffer } from "../../presentation/charts/inspection/chart-offer";
import { Icon } from "../../shared/ui/icons";
import { dayLabel, euroLabel, euroAxisLabel, monthLabel, observationName } from "./model/chart/chart-data";
import { monthEndValues } from "./model/reports/month-kind";
import type { OverviewModel } from "./model/overview-model";
import { portfolioAttention, type AttentionItem } from "./model/attention";
import { returnsYears } from "./model/returns-grid";
import { AnalysisSection } from "./overview-analysis";
import { AboutDataCard } from "./about-data-card";
import { PortfolioValueCard } from "./cards/portfolio-value-card";
import { PortfolioHoldings } from "./overview-holdings";
import "./portfolio-feedback.css";
import { ShowWhen } from "../../shared/ui/show-when";
import { ScreenIntro } from "../../presentation/screen-intro";
import { RowLink } from "../../shared/controls/row-link";
import { Notice } from "../../shared/controls/notice";
import { Card } from "../../shared/controls/cards/card";
import { ButtonLink } from "../../shared/controls/actions/button-link";
import { usePageRoom } from "./use-page-room";
import { useRef } from "preact/hooks";

/** What the portfolio's line is drawn from besides its statements. */
const totalPricesOf = (model: OverviewModel) => ({
  line: model.marketValue,
  invested: model.totals.at(-1)?.invested ?? null,
  monthEnds: monthEndValues(model),
});

/** The portfolio's line over its whole history, which every period is a view of. */
const wholeTotalFor = memoizeLast((model: OverviewModel) =>
  wholeLines(model, [
    {
      id: "value",
      line: portfolioLine(model, 0),
      prices: totalPricesOf(model),
    },
  ]),
);

/** The portfolio's line with its published prices, remembered so an unchanged chart is not drawn again. */
const totalLineFor = memoizeLast((model: OverviewModel, d: Dashboard, step: Granularity) => {
  const whole = wholeTotalFor(model);
  const line = chartLine(
    model,
    {
      paths: d.estimatedIntervals,
      series: d.totalSeries,
      observations: d.estimateObservations,
    },
    totalPricesOf(model),
    { from: d.window.from, step, curve: whole.get("value")?.daily },
  );
  return { ...line, curves: drawnCurves(whole, line.series, step) };
});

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
  /** What the app offers about the estimated days, on the chart that shows them. */ readonly offer?: ComponentChildren;
}): JSX.Element {
  // The analysis and the facts lie below the first screen: a page change is not kept waiting for them.
  const settled = usePageSettled();
  const page = useRef<HTMLElement>(null);
  usePageRoom(page);
  const { dates, funds, now, kpis } = props.model;
  const market = props.model.marketValue;
  const step = usePointStep(dates, props.range, market !== undefined);
  const lastDate = dates[dates.length - 1];

  if (now === null || lastDate === undefined) {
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

  const markers = props.checkpoints ?? NO_MARKERS;
  const d = dashboardFor(props.model, props.range, markers);
  const { held, bars } = d;
  const line = totalLineFor(props.model, d, step.step);
  const { totals } = props.model;
  const gain = periodGain(
    { ...d.window, lead: line.lead },
    {
      dates,
      values: totals.map(({ value }) => value),
      invested: totals.map(({ invested }) => invested),
    },
    now,
  );
  const attention =
    props.today === undefined
      ? []
      : portfolioAttention({
          source: props.model.source,
          lastStatement: lastDate,
          lastPrice: now.market === null ? undefined : now.date,
          today: props.today,
          pendingChange: props.pendingChange === true,
        });
  const reported = now.months.map((month) => monthSerial(month.period));
  const years = returnsYears({
    reportingMonths: reported,
    changes: now.months.map((month) => month.monthlyGainPercent),
    totals: now.yearTotals,
    pending: now.headline.inProgress ? (reported.at(-1) ?? null) : null,
    currentYear: props.today === undefined ? null : Math.floor(monthSerial(props.today) / 12),
  });

  return (
    <section ref={page} aria-labelledby="overview-heading" class="dash portfolio-dashboard">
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
      <PortfolioValueCard now={now} fundCount={held.length} />
      <PageNav
        whole={settled}
        items={[
          { id: "total-chart-title", label: "Performance" },
          { id: "holdings-heading", label: "Holdings" },
          { id: "monthly-change-title", label: "Trends" },
        ]}
      />

      <div class="cell-8 portfolio-trend">
        <ChartOffer.Provider value={props.offer}>
          <LineChart
            id="total-chart"
            inspectionTooltip
            fillHeight
            updateKey={`${props.range}${market === undefined ? "" : " market"}`}
            title="Performance"
            dots="always"
            note={`Portfolio value against net invested.${step.note}`}
            range={{
              value: props.range,
              options: availableRanges(props.model.dates, pricedTo(props.model)),
              onChange: props.onRangeChange,
            }}
            periodFigures={<PeriodGainLine gain={gain} end={now.date} />}
            closeUp={isWeeks(props.range)}
            {...step.chartProps}
            description="Two lines over time: the value of all funds, and the cash invested in them, dashed."
            series={line.series}
            curves={line.curves}
            estimatedIntervals={line.paths}
            estimateObservations={line.observations}
            fillFirst
            formatTime={namesDays(props.range) ? dayLabel : monthLabel}
            nameObservation={observationName(
              props.model.dates,
              markers.map((marker) => marker.date),
            )}
            formatValue={euroLabel}
            formatAxisValue={euroAxisLabel}
            emptyMessage="There is nothing to plot yet."
          />
        </ChartOffer.Provider>
      </div>

      <PortfolioHoldings funds={funds} held={held} closed={d.closed} />

      {settled && (
        <>
          <AnalysisSection
            model={props.model}
            range={props.range}
            bars={bars}
            step={step.step}
            marksDays={step.chartProps.marksDays === true}
            years={years}
          />

          <AboutDataCard
            dates={props.model.dates}
            monthCount={now.months.length}
            fundCount={props.model.funds.length}
            kpis={kpis}
          />
        </>
      )}
    </section>
  );
}
