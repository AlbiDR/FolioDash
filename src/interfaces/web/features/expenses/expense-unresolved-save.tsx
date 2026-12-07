import type { JSX } from "preact";
import { useState } from "preact/hooks";

/**
 * The actions for a save whose outcome is unknown, wherever it is shown: check the original save, or, once the person
 * confirms, give it up. Giving up re-reads Google first and discards only a save Google does not hold.
 */
export function ExpenseUnresolvedSave(props: {
  readonly busy: boolean;
  readonly checkLabel: string;
  readonly onCheck: () => void;
  readonly onDiscard?: (() => Promise<boolean>) | undefined;
}): JSX.Element {
  const [confirming, setConfirming] = useState(false);
  if (confirming && props.onDiscard !== undefined) {
    const discard = props.onDiscard;
    return (
      <>
        <p>
          Discard the earlier save? Google is checked first, and the save is discarded only if Google does not hold it.
          Its amounts come back to the form so you can save them again.
        </p>
        <button
          type="button"
          disabled={props.busy}
          onClick={() => {
            void discard().then(() => {
              setConfirming(false);
            });
          }}
        >
          Discard and keep amounts
        </button>
        <button
          type="button"
          disabled={props.busy}
          onClick={() => {
            setConfirming(false);
          }}
        >
          Keep waiting
        </button>
      </>
    );
  }
  return (
    <>
      <button type="button" disabled={props.busy} onClick={props.onCheck}>
        {props.checkLabel}
      </button>
      {props.onDiscard !== undefined && (
        <button
          type="button"
          disabled={props.busy}
          onClick={() => {
            setConfirming(true);
          }}
        >
          It never arrived
        </button>
      )}
    </>
  );
}
