import type { JSX, RefObject } from "preact";
import type { LedgerState } from "../../../../../core/portfolio/ledger";
import type { IsoDate } from "../../../../../core/values/iso-date";
import { ShowWhen } from "../../../shared/ui/show-when";
import { ReplacingNotice } from "./replacing-notice";
import { SavedNotice } from "./saved-notice";

/** What stands above the import: that a statement was just saved, and which one is being replaced. */
export function ImportNotices(props: {
  readonly recorded: IsoDate | null;
  /** The recorded statement took the place of a saved one. */
  readonly replaced: boolean;
  readonly replacing: { readonly ledger: LedgerState; readonly of: IsoDate } | null;
  readonly ledger: LedgerState;
  readonly remote: boolean;
  readonly message: RefObject<HTMLParagraphElement | null>;
  readonly disabled: boolean;
  /** Counts saved words that were overtaken by a change: those go at once, as the change has its own word. */
  readonly round: number;
  /** A file is read or being read for the statement being replaced. */
  readonly chosen: boolean;
  readonly onAnother: () => void;
  /** Present where a saved statement can be edited. */
  readonly onEdit: ((asked: { readonly date: IsoDate; readonly from: HTMLElement }) => void) | undefined;
  readonly onKeep: () => void;
}): JSX.Element {
  const { onEdit } = props;
  return (
    <>
      <ShowWhen key={props.round} value={props.recorded}>
        {(date) => (
          <SavedNotice
            date={date}
            ledger={props.ledger}
            remote={props.remote}
            replaced={props.replaced}
            message={props.message}
            onAnother={props.onAnother}
            changeDisabled={props.disabled}
            onChange={
              onEdit === undefined
                ? undefined
                : (from) => {
                    onEdit({ date, from });
                  }
            }
          />
        )}
      </ShowWhen>
      <ShowWhen value={props.replacing}>
        {(correction) => (
          <ReplacingNotice
            ledger={correction.ledger}
            of={correction.of}
            disabled={props.disabled}
            chosen={props.chosen}
            onCancel={props.onKeep}
          />
        )}
      </ShowWhen>
    </>
  );
}
