import type { JSX, RefObject } from "preact";
import { useLayoutEffect, useRef, useState } from "preact/hooks";
import { parseItalianAmount } from "../../../core/values/money";
import { createMotion } from "../shared/motion/animate";
import { shake } from "../shared/motion/shake";
import { Presence } from "../shared/ui/presence";
import { useMaskedAmountInput, usePrivacy } from "./privacy/privacy";

/** Whether a typed amount cannot be used: it is not in Italian notation, or it is below zero. Blank counts as unusable. */
export function isUnusableAmount(text: string): boolean {
  const cents = parseItalianAmount(text);
  return cents === null || cents < 0;
}

/**
 * The one field a person types a euro amount into: its label, the masked input, what to type, what empty means and what
 * is wrong. While amounts are hidden it shows the mask, and a press, Enter or Space shows the amounts again.
 *
 * The screen decides when an amount is wrong; the field only says it. A field that becomes wrong shakes once, but never
 * under the person's fingers: an amount still being typed waits until it is committed.
 */
export function AmountField(props: {
  readonly id: string;
  readonly label: string;
  readonly value: string;
  readonly onInput: (value: string) => void;
  /** Where the currency is said: after the label, or as a sign inside the box, which then is the whole field. */
  readonly currency?: "label" | "sign";
  /** Keeps the label for screen readers only, where a heading beside the field already names it. */
  readonly labelHidden?: boolean;
  readonly placeholder?: string;
  readonly hint?: string;
  /** Keeps the hint for screen readers only. */
  readonly hintHidden?: boolean;
  /** A field that may stay empty says what empty means, so leaving it is a choice that can be seen and remembered. */
  readonly emptyMeans?: string;
  /** Ids of an explanation, or of an error, that the screen shows once for a whole group of fields. */
  readonly describedBy?: string | undefined;
  /** What is wrong with the amount, shown under it. */
  readonly error?: string | undefined;
  /** The amount is wrong and the screen says why elsewhere. An `error` implies it. */
  readonly invalid?: boolean;
  readonly required?: boolean;
  readonly disabled?: boolean;
  readonly inputRef?: RefObject<HTMLInputElement | null>;
  /** Replaces the privacy provider's way of showing the amounts again. */
  readonly onReveal?: (() => void) | undefined;
  readonly class?: string;
  /** Marks a field that holds an accepted amount, for a screen that tints it. */
  readonly filled?: boolean;
}): JSX.Element {
  const { id, value, error, currency = "label" } = props;
  const hidden = usePrivacy();
  const masked = useMaskedAmountInput(props.onReveal)(value);
  const invalid = error !== undefined || props.invalid === true;
  const field = useRef<HTMLDivElement>(null);
  const ownInput = useRef<HTMLInputElement>(null);
  const inputRef = props.inputRef ?? ownInput;
  const [motion] = useState(() => createMotion());
  const typing = useRef(false);
  const wasInvalid = useRef(invalid);

  function drawAttention(): void {
    const edge = currency === "sign" ? field.current : inputRef.current;
    if (edge !== null) shake(edge, motion);
  }
  /** The person has finished typing: they left the field or pressed Enter. Never `onChange`, which preact/compat, loaded
   * by the app, turns into an input event. */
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
  const input = (
    <input
      ref={inputRef}
      id={id}
      type="text"
      inputMode="decimal"
      autoComplete="off"
      placeholder={props.placeholder}
      required={props.required}
      disabled={props.disabled}
      // Always stated: Safari and Firefox otherwise announce an empty required field as wrong before anyone typed in it.
      aria-invalid={invalid}
      aria-describedby={describedBy.length === 0 ? undefined : describedBy.join(" ")}
      {...masked}
      onInput={(event) => {
        typing.current = true;
        props.onInput(event.currentTarget.value);
      }}
      onBlur={commit}
      onKeyDown={(event) => {
        if (!hidden && event.key === "Enter") commit();
        if (!hidden || (event.key !== "Enter" && event.key !== " ")) return;
        // A hidden amount is shown first, never submitted unseen.
        event.preventDefault();
        masked.onClick();
      }}
    />
  );
  return (
    <div
      ref={field}
      class={`field amount-field${props.class === undefined ? "" : ` ${props.class}`}`}
      data-invalid={invalid}
      data-filled={props.filled}
    >
      <label for={id} class={props.labelHidden === true ? "visually-hidden" : undefined}>
        {props.label}
        {currency === "label" && <span class="amount-currency"> (EUR)</span>}
      </label>
      {currency === "sign" ? (
        <span class="amount-box">
          {input}
          <span class="amount-unit" aria-hidden="true">
            €
          </span>
        </span>
      ) : (
        input
      )}
      <Presence show={error !== undefined}>
        {error !== undefined && (
          <p id={`${id}-error`} class="amount-error">
            {error}
          </p>
        )}
      </Presence>
      {props.emptyMeans !== undefined && (
        <Presence show={value.trim() === ""}>
          <p class="hint amount-empty-note">{props.emptyMeans}</p>
        </Presence>
      )}
      {props.hint !== undefined && (
        <p id={`${id}-hint`} class={props.hintHidden === true ? "visually-hidden" : "hint amount-hint"}>
          {props.hint}
        </p>
      )}
    </div>
  );
}
