import type { ComponentChildren, JSX } from "preact";
import { useId, useLayoutEffect, useRef } from "preact/hooks";
import { usePendingAction } from "../hooks/use-pending-action";
import { ShowWhen } from "../ui/show-when";
import { Notice } from "./notice";
import { PendingButton } from "./pending-button";
import { Button, type ButtonLevel } from "./actions/button";

/** The second press of a double click lands where the first one was, on an answer that has only just appeared. */
const STRAY_PRESS_MS = 500;

/**
 * A button that asks before it acts. The question takes the button's place, the safe answer takes the focus, and Escape
 * gives the safe answer too. Keeping things as they are returns the focus to the button.
 *
 * The question is part of the page, so nothing behind it is blocked and it is a named group, never an alert dialog. It
 * closes when the action ends, whatever came of it: what came of it is the screen's to say, and the screen moves the
 * focus where the button does not survive its own action. The rules for the two answers are those of Astryx's
 * AlertDialog (MIT, Meta), recorded in docs/design/astryx-reference.md; no code was ported.
 *
 * @catalogue Actions
 * @instead `window.confirm` or a yes-or-no step made by hand
 */
export function ConfirmAction(props: {
  readonly asking: boolean;
  readonly onAsk: (asking: boolean) => void;
  /** The words on the button that asks, or an icon where `name` says what it does. */
  readonly label: ComponentChildren;
  /** Says which one, where several buttons carry the same words. It names the button and the question. */
  readonly name?: string;
  readonly question: string;
  /** What will happen, and what will not. */
  readonly children?: ComponentChildren;
  readonly confirmLabel: string;
  /** For an action that takes time. Without it the button keeps its words while it works. */
  readonly busyLabel?: string;
  readonly keepLabel: string;
  readonly onConfirm: () => unknown;
  /** A reason that neither asking nor confirming is possible now. Keeping always is, until the action has started. */
  readonly disabled: boolean;
  /** The question can be asked and read, but the action it describes is not possible. */
  readonly confirmDisabled?: boolean;
  /** `panel` draws the question as a warning; `plain` is for a question that already stands in a row or a notice. */
  readonly look: "panel" | "plain";
  /** What stands before the button, and makes way for the question with it. */
  readonly beside?: ComponentChildren;
  readonly class?: string;
  /** How much the button matters, as in Button. */
  readonly level?: ButtonLevel;
}): JSX.Element {
  const { asking, onAsk, label, name, question, confirmLabel, disabled } = props;
  const id = useId();
  const { busy, run } = usePendingAction();
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const keep = useRef<HTMLButtonElement>(null);
  const askedAt = useRef(0);
  const wasAsking = useRef(asking);

  useLayoutEffect(() => {
    if (wasAsking.current === asking) return;
    wasAsking.current = asking;
    if (asking) {
      askedAt.current = performance.now();
      keep.current?.focus({ preventScroll: true });
      return;
    }
    // Focus elsewhere was moved there by the person or the screen, and stays.
    const focused = document.activeElement;
    if (focused === document.body || root.current?.contains(focused) === true)
      button.current?.focus({ preventScroll: true });
  }, [asking]);

  /** Once the question has its height, the page scrolls only as far as needed to show all of it. */
  function showWhole(event: TransitionEvent): void {
    if (asking && event.propertyName === "grid-template-rows")
      keep.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }

  async function confirm(event: MouseEvent): Promise<void> {
    // A key or assistive technology reports no click count, and is never stray.
    if (event.detail > 0 && performance.now() - askedAt.current < STRAY_PRESS_MS) return;
    await run(async () => {
      try {
        await props.onConfirm();
      } finally {
        onAsk(false);
      }
    });
  }

  const answers = (
    <>
      <PendingButton
        level="primary"
        busy={busy}
        label={confirmLabel}
        busyLabel={props.busyLabel ?? confirmLabel}
        disabled={disabled || props.confirmDisabled === true}
        onClick={(event) => void confirm(event)}
      />
      <Button
        ref={keep}
        disabled={busy}
        onClick={() => {
          onAsk(false);
        }}
      >
        {props.keepLabel}
      </Button>
    </>
  );
  return (
    <div
      ref={root}
      class={`confirm-action${props.class === undefined ? "" : ` ${props.class}`}`}
      onTransitionEnd={showWhole}
    >
      <div class="confirm-rest" inert={asking}>
        {props.beside}
        <Button
          ref={button}
          level={props.level}
          disabled={disabled}
          aria-label={name}
          onClick={() => {
            onAsk(true);
          }}
        >
          {label}
        </Button>
      </div>
      <ShowWhen value={asking}>
        <div
          class="confirm-question"
          role="group"
          aria-label={name ?? question}
          aria-describedby={name === undefined ? `${id}-details` : `${id}-question ${id}-details`}
          onKeyDown={(event) => {
            if (event.key !== "Escape" || busy) return;
            event.stopPropagation();
            // Inside a panel, Escape answers the question and leaves the panel open.
            event.preventDefault();
            onAsk(false);
          }}
        >
          {props.look === "panel" ? (
            <Notice tone="warning" role="static" title={<span id={`${id}-question`}>{question}</span>} action={answers}>
              <p id={`${id}-details`}>{props.children}</p>
            </Notice>
          ) : (
            <>
              <p>
                <span id={`${id}-question`}>{question}</span> <span id={`${id}-details`}>{props.children}</span>
              </p>
              <div class="confirm-answers">{answers}</div>
            </>
          )}
        </div>
      </ShowWhen>
    </div>
  );
}
