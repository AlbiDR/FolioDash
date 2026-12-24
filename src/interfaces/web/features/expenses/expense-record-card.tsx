import type { JSX } from "preact";
import { StatusTag } from "../../shared/controls/status-tag";
import { formatDateLong, MONTH_NAMES, type IsoDate } from "../../../../core/values/iso-date";
import {
  EXPENSE_LABELS,
  expenseDayKind,
  expenseEntryStatus,
  sumExpenseAmounts,
  type ExpenseDay,
} from "../../../../core/expenses/work-expenses";
import { CheckField } from "../../shared/controls/check-field";
import { SelectField } from "../../shared/controls/select-field";
import { countOf } from "../../presentation/count-text";
import { ExpenseAmount, dayTone, labelFor } from "./expense-format";
import type { ExpenseShared } from "./use-expense-editor";
import { OpenRow } from "../../shared/controls/open-row";
import { InlineDisclosure } from "../../shared/controls/disclosure";
import { RevealGate } from "../../presentation/privacy/reveal-gate";
import { CardDialog } from "../../shared/controls/dialog/card-dialog";
import { usePanelClose } from "../../shared/controls/dialog/panel-close";
import { usePanelRows } from "../../shared/controls/dialog/panel-rows";
import { useFocusAfterRender } from "../../shared/hooks/use-focus-after-render";
import { Button } from "../../shared/controls/actions/button";
import { Card } from "../../shared/controls/cards/card";

export function ExpenseRecordCard(p: { readonly shared: ExpenseShared }): JSX.Element {
  const { props, x } = p.shared;
  const {
    hidden,
    year,
    reviewOnly,
    setReviewOnly,
    month,
    setMonth,
    locked,
    conflicts,
    matchingDays,
    displayedDays,
    chooseVersion,
  } = x;
  return (
    <Card
      as="article"
      id="expense-record"
      class="expense-record"
      title="Your record"
      titleId="expense-record-heading"
      focusable
      // No state, but the row stays: without it the title's focus ring would be as wide as the card.
      state={null}
    >
      <div class="expense-record-filters">
        <SelectField label="Month" value={month} onChange={setMonth}>
          <option value="">All months in {year}</option>
          {Array.from({ length: 12 }, (_, index) => (
            <option key={index} value={String(index + 1).padStart(2, "0")}>
              {MONTH_NAMES[index]}
            </option>
          ))}
        </SelectField>
        <CheckField
          checked={reviewOnly}
          onCheck={(checked) => {
            setReviewOnly(checked);
          }}
        >
          Needs attention only
        </CheckField>
      </div>
      {conflicts
        .filter(
          (conflict) =>
            Number(conflict.date.slice(0, 4)) === year && (month === "" || conflict.date.slice(5, 7) === month),
        )
        .map((conflict) => (
          <div class="expense-conflict" key={conflict.date}>
            <h3>{formatDateLong(conflict.date)} · Conflicting versions</h3>
            <p>
              Two devices changed this day. Review a version, then save a correction. No version has silently replaced
              the other.
            </p>
            {conflict.versions.map((version, index) => (
              <InlineDisclosure key={version.revision} summary={<>Version {index + 1}</>}>
                <dl>
                  {EXPENSE_LABELS.map((label, field) => (
                    <div key={label}>
                      <dt>{label}</dt>
                      <dd>
                        <ExpenseAmount cents={version.amounts[field] ?? null} empty="Blank" />
                      </dd>
                    </div>
                  ))}
                </dl>
                <RevealGate disabled={locked}>
                  {(gated) => (
                    <Button
                      {...gated}
                      disabled={hidden || locked}
                      onClick={() => {
                        chooseVersion(conflict, version.amounts);
                      }}
                    >
                      Review this version
                    </Button>
                  )}
                </RevealGate>
              </InlineDisclosure>
            ))}
          </div>
        ))}
      {displayedDays.length === 0 && (
        <p class="empty-note">
          {props.ready
            ? reviewOnly
              ? "Nothing needs attention in this view."
              : "No recorded days in this view yet. Start with a day above, or choose a past date to backfill."
            : "Your expense record has not been checked yet."}
        </p>
      )}
      <DayList days={displayedDays} shared={p.shared} />
      {matchingDays.length > displayedDays.length && (
        <CardDialog
          class="expense-record-all"
          summary="View all days"
          description={`Showing ${String(displayedDays.length)} of ${String(matchingDays.length)} recorded days in this view.`}
          title={`Your record: ${month === "" ? "" : `${MONTH_NAMES[Number(month) - 1] ?? ""} `}${String(year)}${reviewOnly ? ", needing attention" : ""}`}
        >
          <DayList days={matchingDays} shared={p.shared} inPanel />
        </CardDialog>
      )}
    </Card>
  );
}

/**
 * Recorded days as rows that open the day in the editor. In the panel of all days it shows the panel's first screen
 * while the panel moves, and a day chosen there closes the panel before the editor takes the day and the focus.
 */
function DayList(p: {
  readonly days: readonly ExpenseDay[];
  readonly shared: ExpenseShared;
  readonly inPanel?: boolean;
}): JSX.Element {
  const { props, x } = p.shared;
  const { busy, waiting, report, openDay, editorElement } = x;
  const days = usePanelRows(p.days);
  const closePanel = usePanelClose();
  const focusAfterRender = useFocusAfterRender();
  const open = (date: IsoDate): void => {
    openDay(date);
    editorElement.current?.scrollIntoView({ behavior: "auto", block: "start" });
  };
  return (
    <ul class="expense-record-list">
      {days.map((day) => {
        const status = expenseEntryStatus(day.amounts);
        const filledDay = status.filled;
        const kind = expenseDayKind(day, day.date, props.today, report.startDate);
        return (
          <li key={day.date}>
            <OpenRow
              disabled={busy || waiting}
              onClick={() => {
                if (p.inPanel !== true) {
                  open(day.date);
                  return;
                }
                closePanel(() => {
                  open(day.date);
                  focusAfterRender("expense-entry-heading");
                });
              }}
            >
              <span class="expense-record-label">
                <span class="expense-record-date">{formatDateLong(day.date)}</span>
                <StatusTag class="expense-record-state" tone={dayTone(kind, status.partial)}>
                  {labelFor(kind)}
                  {status.partial
                    ? ` · ${countOf(status.missingRequired.length, "daily cost", "daily costs")} missing`
                    : ""}
                </StatusTag>
              </span>
              <span class="expense-record-value">
                <ExpenseAmount compact cents={filledDay === 0 ? null : sumExpenseAmounts(day.amounts)} />
              </span>
              <span class="visually-hidden">{status.partial ? "Review day" : "Edit day"}</span>
            </OpenRow>
          </li>
        );
      })}
    </ul>
  );
}
