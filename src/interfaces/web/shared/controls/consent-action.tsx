import type { ComponentChildren, JSX } from "preact";
import { useLayoutEffect, useRef, useState } from "preact/hooks";
import { usePendingAction } from "../hooks/use-pending-action";
import { ShowWhen } from "../ui/show-when";
import { CheckField } from "./choices/check-field";
import type { ButtonLevel } from "./actions/button";
import { PendingButton } from "./pending-button";

/**
 * A button that stays locked until the person ticks a sentence saying what it will do.
 *
 * One tick is worth one attempt at one thing. It is spent when the action ends, whatever came of it, and it lapses when
 * what it was given for changes, so an old tick can never approve something the person has not seen. The tick is kept
 * here and nowhere else, so no screen can forget to clear it.
 *
 * @catalogue Actions
 * @instead a disabled button beside a separate tick box
 */
export function ConsentAction(props: {
  /** What the tick is given for: everything that decides what the action would do. Another value is another question. */
  readonly subject: string;
  readonly sentence: ComponentChildren;
  readonly label: string;
  readonly busyLabel: string;
  readonly onConfirm: () => unknown;
  /** A reason that neither the tick nor the button can be used now. */
  readonly disabled: boolean;
  /** A reason that only the button cannot be used now. The tick can already be given. */
  readonly blocked?: boolean;
  /** Says how to unlock the button, until it is ticked. */
  readonly hint?: ComponentChildren;
  /** How much the button matters, as in Button. */
  readonly level?: ButtonLevel;
}): JSX.Element {
  const { subject, disabled } = props;
  const { busy, run } = usePendingAction();
  const [given, setGiven] = useState<string | null>(null);
  const consented = given === subject;
  const box = useRef<HTMLInputElement>(null);
  const returnFocus = useRef(false);

  // Forgotten, not only ignored: going back to the first subject must not bring its tick back.
  useLayoutEffect(() => {
    setGiven((current) => (current === subject ? current : null));
  }, [subject]);

  // The spent button locks, which drops the focus of whoever pressed it by key. The box is the next thing to use.
  useLayoutEffect(() => {
    if (busy || !returnFocus.current || box.current?.disabled !== false) return;
    returnFocus.current = false;
    const focused = document.activeElement;
    if (focused === document.body || (focused instanceof HTMLButtonElement && focused.disabled))
      box.current.focus({ preventScroll: true });
  });

  async function confirm(button: HTMLButtonElement): Promise<void> {
    if (!consented) return;
    returnFocus.current = document.activeElement === button;
    await run(async () => {
      try {
        await props.onConfirm();
      } finally {
        setGiven(null);
      }
    });
  }

  return (
    <>
      <CheckField
        class="check-consent"
        inputRef={box}
        checked={consented}
        disabled={disabled || busy}
        onCheck={(checked) => {
          setGiven(checked ? subject : null);
        }}
      >
        {props.sentence}
      </CheckField>
      <ShowWhen value={!consented && props.hint}>{(hint) => <p class="hint">{hint}</p>}</ShowWhen>
      <PendingButton
        level={props.level}
        busy={busy}
        label={props.label}
        busyLabel={props.busyLabel}
        disabled={disabled || props.blocked === true || !consented}
        onClick={(event) => void confirm(event.currentTarget)}
      />
    </>
  );
}
