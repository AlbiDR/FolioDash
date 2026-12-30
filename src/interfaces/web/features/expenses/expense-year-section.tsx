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
          <Card as="article" look="deep" class="expense-annual" aria-label={`Year total for ${String(year)}`}>
            <Stratum step={0}>
              <span class="hero-name">Year total</span>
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
                  title: "Daily average",
                  amount: report.averageDaily,
                  note: `${countOf(report.completeDays, "complete day")}, zero-cost days included`,
                  unavailable: "Record a complete day to see your daily average",
                },
                {
                  title: "Weekly average",
                  amount: report.averageWeekly,
                  note:
                    policy === "completed-periods"
                      ? countOf(report.eligibleWeeks, "finished week")
                      : "Typical five-day week, estimated from your daily average",
                  unavailable: "No finished week to count yet",
                },
                {
                  title: "Monthly average",
                  amount: report.averageMonthly,
                  note:
                    policy === "completed-periods"
                      ? countOf(report.eligibleMonths, "finished month")
                      : "Typical month, estimated from the year's weekdays",
                  unavailable: "No finished month to count yet",
                },
              ].map((metric) => (
                <div class="expense-metric" key={metric.title}>
                  <p class="card-label">{metric.title}</p>
                  <p class="expense-metric-value">
                    <ExpenseAmount compact cents={reportReady ? metric.amount : null} />
                  </p>
                  <p class="stat-caption">
                    {yearConflicts.length > 0
                      ? "Choose a version for each day that has two"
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
                <option value="completed-periods">Finished weeks and months</option>
                <option value="typical-periods">A typical week and month</option>
              </SelectField>
              <p>
                The daily average counts complete days only. A day is complete with both commutes and lunch, or with
                dinner or other expenses alone. A 0 counts as an amount; an empty box does not. A past weekday left
                empty means you were not at work. An incomplete day stays in the list until you enter what is missing.
              </p>
              <p>
                {policy === "completed-periods"
                  ? "The weekly and monthly averages count finished weeks and months that have recorded days and lie wholly between the first of your expenses and the end of the year. One with an incomplete day is left out."
                  : "A typical week is five times your daily average. A typical month is your daily average times the year's weekdays, divided by twelve. These are estimates, not averages of real weeks and months."}
              </p>
              <p>
                The year total counts every amount, also of incomplete days. The estimate for the year counts complete
                days only. Days ahead are left out. Only the averages you see are rounded.
              </p>
              {report.startDate !== null && (
                <p>Your expenses start on {formatDateLong(report.startDate)}. Days before that are not counted.</p>
              )}
            </CardDialog>
          </Card>
        </div>
      </section>
    </>
  );
}
