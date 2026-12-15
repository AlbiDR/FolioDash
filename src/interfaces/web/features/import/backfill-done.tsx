import type { JSX } from "preact";
import { Notice } from "../../shared/controls/notice";
import { saveText } from "../../presentation/save-text";

/** The notice after a save, with the explicit, confirmed way back to the previous history. */
export function BackfillDone(props: {
  /** What the way back would undo, or `null` when it is not offered here. */
  readonly savedRevision: string | null;
  /** The way back was taken and confirmed. Until then the notice speaks of the saved history. */
  readonly undone: boolean;
  readonly confirmRecovery: boolean;
  readonly setConfirmRecovery: (confirmed: boolean) => void;
  readonly restoring: boolean;
  readonly recover: () => Promise<void>;
}): JSX.Element {
  const { savedRevision, undone, confirmRecovery, setConfirmRecovery, restoring, recover } = props;
  return (
    <Notice
      tone="success"
      action={
        savedRevision !== null && (
          <button
            type="button"
            disabled={restoring || !confirmRecovery}
            onClick={() => {
              void recover();
            }}
          >
            Restore the history from before this change
          </button>
        )
      }
    >
      <p>{undone ? saveText.earlierHistoryUndo.saved : saveText.earlierHistory.saved}</p>
      {savedRevision !== null && (
        <label>
          <input
            type="checkbox"
            checked={confirmRecovery}
            onChange={(event) => {
              setConfirmRecovery(event.currentTarget.checked);
            }}
          />{" "}
          I understand this restores the previous history and may remove later changes.
        </label>
      )}
    </Notice>
  );
}
