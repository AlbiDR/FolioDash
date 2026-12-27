import type { ComponentChildren, JSX, RefObject } from "preact";

/**
 * One tick box and the sentence it answers for. The box sits inside its label, so pressing the words ticks it too. The
 * box stays the browser's own, tinted to the accent, so its keys, its state and its place in a form are never ours.
 *
 * @catalogue Fields and choices
 * @instead a bare `<input type="checkbox">`
 */
export function CheckField(props: {
  readonly checked: boolean;
  readonly onCheck: (checked: boolean) => void;
  readonly disabled?: boolean;
  /** The sentence. */
  readonly children: ComponentChildren;
  /** For a screen that moves focus to the box. */
  readonly inputRef?: RefObject<HTMLInputElement | null>;
  /** Marks a tick that is needed and missing, once the person tried to go on without it. */
  readonly invalid?: boolean;
  /** The id of the message that says what is missing. */
  readonly describedBy?: string | undefined;
  readonly class?: string;
}): JSX.Element {
  return (
    <label class={`check${props.class === undefined ? "" : ` ${props.class}`}`}>
      <input
        type="checkbox"
        ref={props.inputRef ?? null}
        checked={props.checked}
        disabled={props.disabled}
        aria-invalid={props.invalid === true ? "true" : undefined}
        aria-describedby={props.describedBy}
        onChange={(event) => {
          props.onCheck(event.currentTarget.checked);
        }}
      />
      <span>{props.children}</span>
    </label>
  );
}
