import type { JSX } from "preact";
import { DateField, todayOnDevice } from "../../presentation/date-field";
import { CheckField } from "../../shared/controls/check-field";
import type {
  ExcelHistoryEntry,
  ExcelHistoryReview,
  planExcelHistory,
} from "../../../../applications/import/excel-history";
import type { LedgerState, StatementCadence } from "../../../../core/portfolio/ledger";
import { parseIsoDate } from "../../../../core/values/iso-date";
import { statementDateIssue } from "../../../../core/statements/import-plan";
import { Amount } from "../../presentation/privacy/privacy";
import { ShowWhen } from "../../shared/ui/show-when";
import { Notice } from "../../shared/controls/notice";
import { LiveStatus } from "../../shared/controls/live-status";
import { IssueList } from "../../shared/controls/issue-list";
import { Button } from "../../shared/controls/actions/button";
import { NamedCard } from "./steps/named-card";

/** The first step: pick the statements to include and check each date, before anything is reviewed. */
export function ExcelDatesStep(props: {
  readonly review: ExcelHistoryReview;
  readonly ledger: LedgerState;
  readonly cadence: StatementCadence;
  readonly entries: readonly ExcelHistoryEntry[];
  readonly setEntries: (update: (current: readonly ExcelHistoryEntry[]) => readonly ExcelHistoryEntry[]) => void;
  readonly change: (id: string, patch: Partial<ExcelHistoryEntry>) => void;
  readonly plan: ReturnType<typeof planExcelHistory>;
  readonly begin: () => void;
}): JSX.Element {
  const { entries, setEntries, change, plan, begin } = props;
  const today = todayOnDevice();
  return (
    <>
      <p class="hint">
        All files were checked locally. Select the statements to include and check every date. They will be reviewed
        oldest first. This selection step does not save anything.
      </p>
      <p class="hint">
        {props.cadence === "valuation-date"
          ? "Select one statement per valuation date. Each date must be later than your latest saved statement."
          : "One statement per calendar month is currently supported. If you have more than one export for a month, select the one you want to use."}
      </p>
      <p class="hint">
        For a workbook with several statements, a full date in each sheet name is proposed (YYYY-MM-DD or DD-MM-YYYY).
        Otherwise enter it below. The workbook's creation date is never applied to all its sheets.
      </p>
      <ShowWhen value={props.review.problems}>
        <Notice tone="error" level={4} title="Choose the files again to resolve these problems">
          <IssueList items={props.review.problems} />
        </Notice>
      </ShowWhen>
      <ShowWhen value={props.review.notices}>
        <Notice tone="warning" role="static" level={4} title="Sheets not included">
          <p>Check that none of these sheets contain statements you need.</p>
          <IssueList items={props.review.notices} />
        </Notice>
      </ShowWhen>
      {props.ledger.snapshots.at(-1) !== undefined && (
        <Button
          onClick={() => {
            const latest = props.ledger.snapshots.at(-1)?.date;
            setEntries((current) =>
              current.map((entry) => {
                const date = parseIsoDate(entry.date);
                return date !== null && statementDateIssue(date, latest, props.cadence) !== null
                  ? { ...entry, selected: false }
                  : entry;
              }),
            );
          }}
        >
          {props.cadence === "valuation-date"
            ? "Exclude statements on or before the latest saved date"
            : "Exclude statements from months already recorded or earlier"}
        </Button>
      )}
      <div class="excel-statements">
        {entries.map((entry) => (
          <NamedCard
            key={entry.id}
            class="excel-statement"
            name={`${entry.fileName} / ${entry.sheet.name}`}
            data-included={entry.selected}
          >
            <CheckField
              checked={entry.selected}
              onCheck={(selected) => {
                change(entry.id, { selected });
              }}
            >
              Include this statement
            </CheckField>
            <DateField
              id={`batch-date-${entry.id}`}
              label="Statement date"
              value={entry.date}
              notAfter={today}
              disabled={!entry.selected}
              onDate={(date) => {
                change(entry.id, { date });
              }}
            />
            {entry.sheet.outcome.ok ? (
              <p>
                {entry.sheet.outcome.statement.funds.length} funds. Funds subtotal:{" "}
                <Amount cents={entry.sheet.outcome.statement.fundsSubtotal} />.
              </p>
            ) : (
              <Notice tone="error" role="static">
                <IssueList
                  items={entry.sheet.outcome.issues.map((issue) => ({
                    message: issue.message,
                    cells: issue.cell === null ? [] : [issue.cell],
                  }))}
                />
                <p>Choose a fresh bank export, or exclude this statement.</p>
              </Notice>
            )}
          </NamedCard>
        ))}
      </div>
      <ShowWhen value={!plan.ok && plan.messages}>
        {(messages) => (
          <Notice tone="error" role="status">
            <IssueList items={messages} />
          </Notice>
        )}
      </ShowWhen>
      <LiveStatus class="hint" quietAtFirst>
        {entries.filter((entry) => entry.selected).length} of {entries.length} statements selected.
      </LiveStatus>
      <Button level="primary" disabled={!plan.ok || props.review.problems.length > 0} onClick={begin}>
        Review selected statements in date order
      </Button>
    </>
  );
}
