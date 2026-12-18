import type { ComponentChildren, JSX } from "preact";
import { useId, useLayoutEffect, useRef, useState } from "preact/hooks";
import { createMotion } from "../motion/animate";
import { shake } from "../motion/shake";
import { ShowWhen } from "../ui/show-when";

/** What a field gives its control, so the label, the hint and the error all belong to it. Spread it on the control. */
export interface FieldControl {
  readonly id: string;
  readonly "aria-invalid": boolean;
  readonly "aria-describedby": string | undefined;
}

/**
 * One labelled control: its label, the control itself, what is wrong and what to enter. The caller draws the control
 * from the attributes it is given, so a field holds an input, a select, a text area or a file picker alike.
 *
 * The screen decides when an answer is wrong; the field only says it. A field that becomes wrong shakes once, but never
 * under the person's fingers: an answer still being typed waits until they leave the field or press Enter.
 *
 * @catalogue Fields and choices
 * @instead a label, hint and error written by hand around a control
 */
export function Field(props: {
  readonly label: ComponentChildren;
  readonly children: (control: FieldControl) => ComponentChildren;
  /** Needed only where something else refers to the control, such as moving focus to it. */
  readonly id?: string;
  /** Keeps the label for screen readers only, where a heading beside the field already names it. */
  readonly labelHidden?: boolean;
  /** What is wrong, shown under the control. */
  readonly error?: string | undefined;
  /** The answer is wrong and the screen says why elsewhere. An `error` implies it. */
  readonly invalid?: boolean;
  readonly hint?: ComponentChildren;
  /** Keeps the hint for screen readers only. */
  readonly hintHidden?: boolean;
  /** Ids of an explanation, or of an error, that the screen shows elsewhere. */
  readonly describedBy?: string | undefined;
  /** Anything else that belongs to the field, between its error and its hint. */
  readonly note?: ComponentChildren;
  /**
   * What shakes: the control, its box when signs are drawn over the control, or the field when it is one box around
   * everything.
   */
  readonly edge?: "control" | "box" | "field";
  readonly class?: string;
  /** Marks a field that holds an accepted answer, for a screen that tints it. */
  readonly filled?: boolean | undefined;
}): JSX.Element {
  const ownId = useId();
  const { id = ownId, error } = props;
  const invalid = error !== undefined || props.invalid === true;
  const field = useRef<HTMLDivElement>(null);
  const [motion] = useState(() => createMotion());
  const typing = useRef(false);
  const wasInvalid = useRef(invalid);

  function drawAttention(): void {
    const control = document.getElementById(id);
    const edge = { control, box: control?.parentElement ?? null, field: field.current }[props.edge ?? "control"];
    if (edge !== null) shake(edge, motion);
  }
  /** Never `onChange`: preact/compat, which the app loads, turns it into an input event on a text field. */
  function commit(): void {
    if (typing.current && invalid) drawAttention();
    typing.current = false;
  }
  useLayoutEffect(() => {
    if (invalid && !wasInvalid.current && !typing.current) drawAttention();
    wasInvalid.current = invalid;
  }, [invalid]);

  const describedBy = [
    error === undefined ? undefined : `${id}-error`,
    props.describedBy,
    props.hint === undefined ? undefined : `${id}-hint`,
  ].filter((part) => part !== undefined);
  return (
    <div
      ref={field}
      class={`field${props.class === undefined ? "" : ` ${props.class}`}`}
      data-invalid={invalid}
      data-filled={props.filled}
      // Captured, so it is known before the control's own handler runs: the page can redraw between the two.
      onInputCapture={() => {
        typing.current = true;
      }}
      onFocusOut={commit}
      onKeyDown={(event) => {
        if (event.key === "Enter") commit();
      }}
    >
      <label for={id} class={props.labelHidden === true ? "visually-hidden" : undefined}>
        {props.label}
      </label>
      {props.children({
        id,
        // Always stated: Safari and Firefox otherwise announce an empty required field as wrong before anyone used it.
        "aria-invalid": invalid,
        "aria-describedby": describedBy.length === 0 ? undefined : describedBy.join(" "),
      })}
      <ShowWhen value={error}>
        {(error) => (
          <p id={`${id}-error`} class="field-error">
            {error}
          </p>
        )}
      </ShowWhen>
      {props.note}
      {props.hint !== undefined && (
        <p id={`${id}-hint`} class={props.hintHidden === true ? "visually-hidden" : "hint"}>
          {props.hint}
        </p>
      )}
    </div>
  );
}
