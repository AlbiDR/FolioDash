import type { JSX } from "preact";

/**
 * The way out of an unknown save outcome: it reads the spreadsheet and writes nothing. While the reading runs the
 * button is disabled and says so.
 */
export function CheckSaveButton(props: { readonly onCheck: () => void; readonly checking?: boolean }): JSX.Element {
  const checking = props.checking === true;
  return (
    <button type="button" disabled={checking} onClick={props.onCheck}>
      {checking ? "Checking the save…" : "Check what happened"}
    </button>
  );
}
