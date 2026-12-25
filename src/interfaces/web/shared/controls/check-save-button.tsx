import type { JSX } from "preact";
import { PendingButton } from "./pending-button";

/**
 * The way out of an unknown save outcome: it reads the spreadsheet and writes nothing. While the reading runs the
 * button is disabled and says so.
 *
 * @catalogue Actions
 * @instead a retry after a save whose outcome is unknown
 */
export function CheckSaveButton(props: { readonly onCheck: () => void; readonly checking?: boolean }): JSX.Element {
  return (
    <PendingButton
      level="primary"
      busy={props.checking === true}
      label="Check what happened"
      busyLabel="Checking the save…"
      onClick={props.onCheck}
    />
  );
}
