import type { JSX } from "preact";
import { ExpenseUnresolvedSave } from "./expense-unresolved-save";
import type { ExpenseShared } from "./use-expense-editor";
import { LiveStatus } from "../../shared/controls/live-status";
import { Notice } from "../../shared/controls/notice";
import { ShowWhen } from "../../shared/ui/show-when";

/**
 * What the last save did, and the way to settle one that is uncertain. It belongs to the save dock, beside the button
 * that caused it: on a phone the text under the dock is below the screen, so a refused save looked like a dead button.
 */
export function ExpenseSaveStatus(p: { readonly shared: ExpenseShared }): JSX.Element {
  const { props, x } = p.shared;
  return (
    <LiveStatus as="div" class="expense-save-feedback">
      {x.pending === null && <p key={x.feedback}>{x.feedback}</p>}
      <ShowWhen value={x.pending !== null}>
        <Notice
          tone="unknown"
          role="static"
          action={
            <ExpenseUnresolvedSave
              busy={x.busy}
              checkLabel="Check save outcome"
              onCheck={() => void x.save(true)}
              onDiscard={props.onDiscardPending === undefined ? undefined : x.discardStoredSave}
            />
          }
        >
          <p key={x.feedback}>{x.feedback}</p>
        </Notice>
      </ShowWhen>
    </LiveStatus>
  );
}
