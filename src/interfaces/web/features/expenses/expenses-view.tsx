import { ShowWhen } from "../../shared/ui/show-when";
import { ScreenIntro } from "../../presentation/screen-intro";
import type { JSX } from "preact";
import { PageNav } from "../../shared/ui/page-nav";
import { ExpenseEntryCard } from "./expense-entry-card";
import { ExpenseRecordCard } from "./expense-record-card";
import { ExpenseWeekCard } from "./expense-week-card";
import { ExpenseYearSection } from "./expense-year-section";
import { ExpenseUnresolvedSave } from "./expense-unresolved-save";
import type { ExpensesViewProps } from "./expense-types";
import { useExpenseEditor } from "./use-expense-editor";
import { Notice } from "../../shared/controls/notice";
import "./styles/base.css";
import "./styles/record-a-day.css";
import "./styles/save-panel.css";
import "./styles/week-and-year.css";
import "./styles/categories-and-record.css";
import "./styles/responsive-and-hover.css";
import "./styles/day-rows.css";
import { saveText } from "../../presentation/save-text";
import { Button } from "../../shared/controls/actions/button";

/** All amounts and eligibility come from the canonical expense model. This view owns only drafts and inspection. */
export function ExpensesView(props: ExpensesViewProps): JSX.Element {
  const x = useExpenseEditor(props);
  const shared = { props, x };
  const { recordsNotice, busy, pending, yearConflictNote, checkStoredSave, discardStoredSave } = x;

  return (
    <section class="dash expenses-dashboard">
      <ScreenIntro>Record each day's spending and see how the week and year add up.</ScreenIntro>
      <ShowWhen value={recordsNotice} class="cell-12">
        <Notice
          tone="info"
          action={
            props.onRefresh !== undefined && (
              <Button disabled={busy} onClick={() => void props.onRefresh?.()}>
                Check records
              </Button>
            )
          }
        >
          <p>{recordsNotice}</p>
        </Notice>
      </ShowWhen>
      <ShowWhen value={props.pending === true && pending === null} class="cell-12">
        <Notice
          tone="unknown"
          role="status"
          action={
            <ExpenseUnresolvedSave
              busy={busy}
              checkLabel="Check original save"
              onCheck={() => void checkStoredSave()}
              onDiscard={props.onDiscardPending === undefined ? undefined : discardStoredSave}
            />
          }
        >
          <p>{saveText.unresolved.expense}</p>
        </Notice>
      </ShowWhen>
      <ShowWhen value={yearConflictNote} class="cell-12">
        <Notice tone="warning">
          <p>
            This year has conflicting day versions. Its summaries remain unavailable until those days are resolved
            below.
          </p>
        </Notice>
      </ShowWhen>

      <ExpenseEntryCard shared={shared} />

      <ExpenseWeekCard shared={shared} />

      <PageNav
        items={[
          { id: "expense-year-heading", label: "Year" },
          { id: "expense-breakdown", label: "Categories" },
          { id: "expense-record-heading", label: "Record" },
        ]}
      />

      <ExpenseYearSection shared={shared} />

      <ExpenseRecordCard shared={shared} />
    </section>
  );
}
