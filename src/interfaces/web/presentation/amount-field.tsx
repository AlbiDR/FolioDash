import type { ComponentChildren, JSX, RefObject } from "preact";
import { parseTypedAmount } from "../../../core/values/money";
import { Field } from "../shared/controls/field";
import { ShowWhen } from "../shared/ui/show-when";
import { LengthStages, type StagedWords } from "../shared/ui/words/length-stages";
import { typedAmount } from "./figures/italian-decimal";
import { maskNumbers } from "./privacy/privacy-choice";
import { useMaskedAmountInput, usePrivacy } from "./privacy/privacy";

/**
 * Whether a typed amount cannot be used: it cannot be read as one, or it is below zero. Blank counts as unusable.
 *
 * @catalogue Amounts and privacy
 * @instead checking a typed amount by hand
 */
export function isUnusableAmount(text: string): boolean {
  const cents = parseTypedAmount(text);
  return cents === null || cents < 0;
}

/**
 * The one field a person types a euro amount into: a Field that names the currency, hides the amount with the privacy
 * choice and says what empty means. While amounts are hidden it shows the mask, and a press, Enter or Space shows the
 * amounts again. A placeholder is masked too, because it may hold an earlier amount. Once the person leaves it, it shows the
 * amount as it was read (`1500` becomes `1˙500,00`), so a slip is seen at once; what cannot be read stays as it was typed.
 *
 * @catalogue Fields and choices
 * @instead a text input for euros
 */
export function AmountField(props: {
  readonly id: string;
  /** What the amount is, in one length or in stages. */
  readonly label: StagedWords;
  /** The longest label of the fields in the same row, so they shorten together. */
  readonly labelBeside?: readonly StagedWords[];
  readonly value: string;
  readonly onInput: (value: string) => void;
  /** Where the currency is said: after the label, or as a sign inside the box, which then is the whole field. */
  readonly currency?: "label" | "sign";
  readonly labelHidden?: boolean;
  readonly placeholder?: string;
  readonly hint?: string;
  readonly hintHidden?: boolean;
  /** A field that may stay empty says what empty means, so leaving it is a choice that can be seen and remembered. */
  readonly emptyMeans?: string;
  /** Anything else that belongs to the field, such as a figure that can be typed with one press. */
  readonly note?: ComponentChildren;
  readonly describedBy?: string | undefined;
  readonly error?: string | undefined;
  readonly invalid?: boolean;
  readonly required?: boolean;
  readonly disabled?: boolean;
  readonly inputRef?: RefObject<HTMLInputElement | null>;
  /** Replaces the privacy provider's way of showing the amounts again. */
  readonly onReveal?: (() => void) | undefined;
  readonly class?: string;
}): JSX.Element {
  const {
    value,
    currency = "label",
    inputRef,
    onReveal,
    emptyMeans,
    labelBeside,
    note,
    placeholder,
    required,
    disabled,
    ...field
  } = props;
  const hidden = usePrivacy();
  const masked = useMaskedAmountInput(onReveal)(value);
  return (
    <Field
      {...field}
      class={`amount-field${props.class === undefined ? "" : ` ${props.class}`}`}
      edge={currency === "sign" ? "field" : "control"}
      label={
        <>
          {typeof props.label === "string" ? (
            props.label
          ) : (
            <LengthStages words={props.label} {...(labelBeside === undefined ? {} : { beside: labelBeside })} />
          )}
          {currency === "label" && <span class="amount-currency"> (EUR)</span>}
        </>
      }
      note={
        <>
          <ShowWhen value={value.trim() === "" ? emptyMeans : undefined}>
            {(words) => <p class="hint amount-empty-note">{words}</p>}
          </ShowWhen>
          {note}
        </>
      }
    >
      {(control) => {
        const input = (
          <input
            {...control}
            {...(inputRef === undefined ? {} : { ref: inputRef })}
            type="text"
            inputMode="decimal"
            autoComplete="off"
            placeholder={hidden && placeholder !== undefined ? maskNumbers(placeholder) : placeholder}
            required={required}
            disabled={disabled}
            {...masked}
            onInput={(event) => {
              props.onInput(event.currentTarget.value);
            }}
            onBlur={(event) => {
              // From the box itself: what was typed last may not have been drawn yet.
              const typed = event.currentTarget.value;
              const read = hidden ? null : parseTypedAmount(typed);
              if (read !== null && typedAmount(read) !== typed) props.onInput(typedAmount(read));
            }}
          />
        );
        if (currency === "label") return input;
        return (
          <span class="amount-box">
            {input}
            <span class="amount-unit" aria-hidden="true">
              €
            </span>
          </span>
        );
      }}
    </Field>
  );
}
