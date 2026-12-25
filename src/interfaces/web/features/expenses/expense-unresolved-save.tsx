import type { JSX } from "preact";
import { useState } from "preact/hooks";
import { ConfirmAction } from "../../shared/controls/confirm-action";
import { Button } from "../../shared/controls/actions/button";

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
  const [asking, setAsking] = useState(false);
  const check = (
    <Button level="primary" disabled={props.busy} onClick={props.onCheck}>
      {props.checkLabel}
    </Button>
  );
  if (props.onDiscard === undefined) return check;
  return (
    <ConfirmAction
      look="plain"
      asking={asking}
      onAsk={setAsking}
      beside={check}
      label="It never arrived"
      question="Discard the earlier save?"
      confirmLabel="Discard and keep amounts"
      busyLabel="Checking Google…"
      keepLabel="Keep waiting"
      disabled={props.busy}
      onConfirm={props.onDiscard}
    >
      Google is checked first, and the save is discarded only if Google does not hold it. Its amounts come back to the
      form so you can save them again.
    </ConfirmAction>
  );
}
