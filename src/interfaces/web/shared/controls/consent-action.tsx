import type { ComponentChildren, JSX } from "preact";
import { useLayoutEffect, useState } from "preact/hooks";
import { usePendingAction } from "../hooks/use-pending-action";
import type { ButtonLevel } from "./actions/button";
import { ConfirmAction } from "./confirm-action";

/**
 * A `ConfirmAction` for a lasting change, whose question belongs to exactly what the person was looking at.
 *
 * One yes is worth one attempt at one thing. The question closes when the action ends, whatever came of it, and it
 * closes when what it was asked about changes, so it can never approve something the person has not seen. Whether it is
 * open is kept here and nowhere else, so no screen can forget to close it.
 *
 * @catalogue Actions
 * @instead a tick box that unlocks a button, or a ConfirmAction that outlives what it asked about
 */
export function ConsentAction(props: {
  /** What the question is about: everything that decides what the action would do. Another value is another question. */
  readonly subject: string;
  readonly label: string;
  readonly question: string;
  /** What will happen, and what will not. */
  readonly children: ComponentChildren;
  readonly confirmLabel: string;
  readonly busyLabel: string;
  readonly keepLabel: string;
  readonly onConfirm: () => unknown;
  /** A reason that neither asking nor confirming is possible now. */
  readonly disabled: boolean;
  /** A reason that only the action is not possible now. The question can already be read, and stays open. */
  readonly blocked?: boolean;
  /** `plain` where the question already stands in a notice. */
  readonly look?: "panel" | "plain";
  /** How much the button matters, as in Button. */
  readonly level?: ButtonLevel;
}): JSX.Element {
  const { subject, blocked, look, onConfirm, children, ...asked } = props;
  const [askedFor, setAskedFor] = useState<string | null>(null);
  const { busy, run } = usePendingAction();

  // Forgotten, not only ignored: going back to the first subject must not open its question again.
  useLayoutEffect(() => {
    setAskedFor(null);
  }, [subject]);

  return (
    <ConfirmAction
      {...asked}
      class="consent-action"
      look={look ?? "panel"}
      // An action under way may change its own subject, and still says that it is working.
      asking={busy || askedFor === subject}
      onAsk={(asking) => {
        setAskedFor(asking ? subject : null);
      }}
      confirmDisabled={blocked === true}
      onConfirm={() =>
        run(async () => {
          await onConfirm();
        })
      }
    >
      {children}
    </ConfirmAction>
  );
}
