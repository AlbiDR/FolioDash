import type { JSX } from "preact";
import { useRef } from "preact/hooks";
import { LengthStages } from "../../shared/ui/words/length-stages";
import { StatusTag } from "../../shared/controls/status-tag";
import { formatDateLong } from "../../../../core/values/iso-date";
import { expenseReportFor } from "./expense-reports";
import { ExpenseCategories } from "./expense-categories";
import { ExpenseAmount } from "./expense-format";
import { ExpenseYearStrip } from "./expense-year-strip";
import type { ExpenseShared } from "./use-expense-editor";
import { countOf } from "../../presentation/count-text";
import { CardDialog } from "../../shared/controls/dialog/card-dialog";
import { RowLink } from "../../shared/controls/row-link";
import { SelectField } from "../../shared/controls/select-field";
import { Card } from "../../shared/controls/cards/card";
import { Stratum } from "../../shared/controls/cards/stratum";
import { useStepCamera } from "../../shared/motion/step/step-camera";

/** What another year changes. The names of the figures are the same in every year, so they stand still. */
const YEAR_PARTS = [
  "#expense-year-heading",
  ".hero-value",
  ".expense-annual .hint",
  ".expense-projection .expense-total",
  ".row-link-detail",
  ".card-subtitle",
  ".expense-metric-value",
  ".stat-caption",
  ".expense-categories-total",
  ".expense-category-figure",
];

export function ExpenseYearSection(p: { readonly shared: ExpenseShared }): JSX.Element {
  const { x } = p.shared;
  const { hidden, year, setYear, policy, setPolicy, setMonth, showRecord, report, yearConflicts, reportReady, years } =
    x;
  const categoriesReady = reportReady && report.totalYearly !== null;
  const recordedDays = report.completeDays + report.partialDays;
  const section = useRef<HTMLElement>(null);
  useStepCamera(section, String(year), YEAR_PARTS, hidden);
  return (
    <>
      <section ref={section} class="expense-year-section" aria-labelledby="expense-year-heading">
        <div class="expense-section-heading">
          <h2 id="expense-year-heading" tabIndex={-1}>
            Year {year}
          </h2>
          {years.length > 1 && (
            <ExpenseYearStrip
              years={years}
              year={year}
              totalOf={(value) =>
                expenseReportFor(p.shared.props.days, value, p.shared.props.today, policy).totalYearly
              }
              onChoose={(value) => {
                setYear(value);
                setMonth("");
              }}
            />
          )}
        </div>
        <div class="expense-year-grid">
          <Card as="article" look="deep" class="expense-annual" aria-label={`Annual total in ${String(year)}`}>
            <Stratum step={0}>
              <span class="hero-name">Total yearly</span>
              <div>
                <p class="hero-value">
                  <ExpenseAmount cents={reportReady ? report.totalYearly : null} />
                </p>
                <p class="hint">
                  All recorded amounts in this year.
                  {report.partialDays > 0
                    ? ` Includes known amounts from ${countOf(report.partialDays, "incomplete day")}.`
                    : ""}
                </p>
              </div>
            </Stratum>
            <Stratum step={1} holds="text" class="expense-projection">
              <span class="card-label">
                Yearly projection <StatusTag class="expense-state">Estimate</StatusTag>
              </span>
              <p class="expense-total">
                <ExpenseAmount cents={reportReady ? report.yearlyProjection : null} />
              </p>
              <p class="hint">Daily average × {report.weekdaysInYear} weekdays. Holidays and leave are not deducted.</p>
            </Stratum>
            <Stratum step={2} holds="row">
              <RowLink
                href="#expense-record"
                class="expense-recorded-days"
                detail={
                  report.partialDays > 0
                    ? `${String(recordedDays)} · ${String(report.partialDays)} incomplete`
                    : String(recordedDays)
                }
                onClick={(event) => {
                  event.preventDefault();
                  showRecord();
                }}
              >
                Recorded days
              </RowLink>
            </Stratum>
          </Card>
          <Card
            as="section"
            class="expense-averages"
            title="Your averages"
            titleId="expense-averages-heading"
            level={3}
            state={
              <StatusTag class="expense-state">
                {policy === "completed-periods" ? "Completed periods" : "Typical periods · estimate"}
              </StatusTag>
            }
            subtitle={<>Saved entries only, for {year}. Your draft is not included.</>}
          >
            <div class="expense-average-grid">
              {[
                {
                  title: "Average daily",
                  amount: report.averageDaily,
                  note: `${countOf(report.completeDays, "recorded day")}, zero-cost days included`,
                  unavailable: "Record a complete workday to see your daily average",
                },
                {
                  title: "Average weekly",
                  amount: report.averageWeekly,
                  note:
                    policy === "completed-periods"
                      ? countOf(report.eligibleWeeks, "completed eligible week")
                      : "Typical five-day week, estimated from your daily average",
                  unavailable: "No eligible completed week yet",
                },
                {
                  title: "Average monthly",
                  amount: report.averageMonthly,
                  note:
                    policy === "completed-periods"
                      ? countOf(report.eligibleMonths, "completed eligible month")
                      : "Typical month, estimated from the year's weekdays",
                  unavailable: "No eligible completed month yet",
                },
              ].map((metric) => (
                <div class="expense-metric" key={metric.title}>
                  <p class="card-label">{metric.title}</p>
                  <p class="expense-metric-value">
                    <ExpenseAmount compact cents={reportReady ? metric.amount : null} />
                  </p>
                  <p class="stat-caption">
                    {yearConflicts.length > 0
                      ? "Resolve conflicting days to calculate this summary"
                      : metric.amount === null
                        ? metric.unavailable
                        : metric.note}
                  </p>
                </div>
              ))}
            </div>
            <ExpenseCategories report={report} ready={categoriesReady} hidden={hidden} />
            <CardDialog
              class="expense-definitions"
              summary="How these summaries work"
              title={<LengthStages words={["How the expense summaries work", "How summaries work"]} />}
            >
              <SelectField
                label="Weekly and monthly view"
                class="expense-policy"
                value={policy}
                onChange={(value) => {
                  setPolicy(value === "typical-periods" ? "typical-periods" : "completed-periods");
                }}
              >
                <option value="completed-periods">Actual completed periods</option>
                <option value="typical-periods">Estimated typical periods</option>
              </SelectField>
              <p>
                Daily averages use complete days: either dinner or other expenses is entered, or both commutes and lunch
                are recorded. Explicit zeroes count. Optional costs can complete a day on their own; other blanks stay
                blank. All entered costs are included. A blank past weekday inside your tracked history means no onsite
                work. Incomplete routine entries without optional costs stay visible for review and do not count in
                averages.
              </p>
              <p>
                {policy === "completed-periods"
                  ? "Weekly and monthly averages use completed periods with recorded days, wholly inside the year's tracked history. Periods containing an incomplete entry are excluded."
                  : "Typical weeks use five times your daily average. Typical months use the year's weekday count divided by twelve. These are estimates, not averages of actual completed periods."}
              </p>
              <p>
                The yearly total includes every known amount; the projection uses complete days only. Future entries are
                excluded. All figures use exact cents and rounded displayed averages.
              </p>
              {report.startDate !== null && (
                <p>Tracked history begins {formatDateLong(report.startDate)}. Earlier dates have no coverage.</p>
              )}
            </CardDialog>
          </Card>
        </div>
      </section>
    </>
  );
}
