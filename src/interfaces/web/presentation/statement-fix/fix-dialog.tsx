import type { ComponentChildren, JSX } from "preact";
import { formatDateLong } from "../../../../core/values/iso-date";
import { Button } from "../../shared/controls/actions/button";
import { DetailDialog } from "../../shared/controls/dialog/detail-dialog";
import { LiveStatus } from "../../shared/controls/live-status";
import { Notice } from "../../shared/controls/notice";
import { ShowWhen } from "../../shared/ui/show-when";
import type { Corrections } from "./corrections";
import { FixForm } from "./fix-form";
import type { useFixing } from "./use-fixing";

/**
 * The panel that fixes one saved statement, the same wherever it is opened from.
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
  return (
    <DetailDialog
      id="fix-statement"
      open={fix.open}
      onClose={fix.closed}
      opener={fix.opener}
      title={fix.date === null ? "Fix a statement" : `Fix ${formatDateLong(fix.date)}`}
    >
      {fix.date !== null && (
        <FixForm
          key={fix.date}
          corrections={props.corrections}
          date={fix.date}
          isin={props.isin}
          saving={fix.saving}
          locked={fix.locked}
          outcome={<LiveStatus as="div">{fix.outcome}</LiveStatus>}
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
