import type { ComponentChildren, JSX } from "preact";
import { useRef } from "preact/hooks";
import { formatDateLong } from "../../../../core/values/iso-date";
import { Button } from "../../shared/controls/actions/button";
import { DetailDialog } from "../../shared/controls/dialog/detail-dialog";
import { LiveStatus } from "../../shared/controls/live-status";
import { Notice } from "../../shared/controls/notice";
import { ShowWhen } from "../../shared/ui/show-when";
import type { Corrections } from "./corrections";
import { FixForm } from "./fix-form";
import { StatementWhole } from "./statement-whole";
import type { useFixing } from "./use-fixing";

/**
 * The panel that edits one saved statement, the same wherever it is opened from.
 *
 * @catalogue Layout and navigation
 * @instead a screen's own form for correcting a saved statement
 */
export function FixDialog(props: {
  readonly corrections: Corrections;
  readonly fix: ReturnType<typeof useFixing>;
  readonly isin?: string;
}): JSX.Element {
  const { fix } = props;
  // A deleted or redated statement is gone from the history while the panel is still leaving: it keeps what it showed.
  const held = useRef(props.corrections);
  if (fix.open && !fix.saving && props.corrections.ledger.snapshots.some((each) => each.date === fix.date))
    held.current = props.corrections;
  return (
    <DetailDialog
      id="fix-statement"
      open={fix.open}
      onClose={fix.closed}
      opener={fix.opener}
      title={fix.date === null ? "Edit a statement" : `Edit ${formatDateLong(fix.date)}`}
    >
      {fix.date !== null && (
        <FixForm
          key={fix.date}
          corrections={held.current}
          date={fix.date}
          isin={props.isin}
          startOn={fix.fund}
          saving={fix.saving}
          locked={fix.locked}
          outcome={<LiveStatus as="div">{fix.outcome}</LiveStatus>}
          aside={fix.step.name !== "fields"}
          whole={<StatementWhole corrections={held.current} date={fix.date} isin={props.isin} fix={fix} />}
          onSave={fix.save}
          onCancel={fix.close}
        />
      )}
    </DetailDialog>
  );
}

/**
 * How a fix ended, beside the place it was asked from: that it is saved, with the way back where the screen has none of
 * its own, or what stopped it once the panel is closed.
 *
 * @catalogue Messages and status
 * @instead a screen's own word on a corrected statement
 */
export function FixResult(props: {
  readonly fix: ReturnType<typeof useFixing>;
  readonly putBack?: boolean;
  /** What is true now, in one sentence. */
  readonly children: ComponentChildren;
}): JSX.Element {
  const { fix } = props;
  return (
    <>
      <ShowWhen value={fix.saved}>
        {(saved) => (
          <Notice
            class="fix-saved"
            tone="success"
            role="status"
            title={saved.title}
            action={
              props.putBack === true && saved.canPutBack ? (
                <Button disabled={fix.saving || fix.locked} onClick={fix.putBack}>
                  Put it back
                </Button>
              ) : undefined
            }
          >
            <p>{props.children}</p>
          </Notice>
        )}
      </ShowWhen>
      {!fix.open && <LiveStatus as="div">{fix.outcome}</LiveStatus>}
    </>
  );
}
