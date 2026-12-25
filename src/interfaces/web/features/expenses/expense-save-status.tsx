import type { JSX } from "preact";
import { useRef } from "preact/hooks";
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
  // The card comes in with its motion but goes at once: a settled save leaves no way to check or discard it on the page,
  // not even while a card slides away. A new key gives the next unknown save a card of its own.
  const held = x.pending !== null;
  const last = useRef({ held, round: 0 });
  if (last.current.held !== held) last.current = { held, round: last.current.round + (held ? 0 : 1) };
  // Its room opens and closes with what is said, so the panel around it does not jump.
  return (
    <ShowWhen value={held || x.feedback !== ""}>
      <LiveStatus as="div" class="expense-save-feedback">
        {!held && <p key={x.feedback}>{x.feedback}</p>}
        <ShowWhen key={last.current.round} value={held}>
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
    </ShowWhen>
  );
}
