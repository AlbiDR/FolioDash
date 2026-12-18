import type { ComponentChildren, JSX } from "preact";
import { type IsoDate, formatDateLong, parseIsoDate, toIsoDate } from "../../../core/values/iso-date";
import { Field } from "../shared/controls/field";

/**
 * Today in the person's own calendar, on this device. A clock outside the supported years is refused, not guessed.
 *
 * @catalogue Behaviour
 * @instead `new Date()` for today's date
 */
export function todayOnDevice(): IsoDate {
  const now = new Date();
  const today = toIsoDate(now.getFullYear(), now.getMonth() + 1, now.getDate());
  if (today === null) throw new Error("The device date is outside the supported range.");
  return today;
}

/** Whether a typed date falls after the last one allowed. An incomplete date is not late, only unfinished. */
export function isLateDate(value: string, notAfter: IsoDate | undefined): boolean {
  const date = parseIsoDate(value);
  return notAfter !== undefined && date !== null && date > notAfter;
}

/**
 * The one field a person picks a date in: a Field around the browser's own date picker. Given `notAfter`, the picker
 * stops on that day, and a date typed past it is said to be wrong at once, so a screen only has to refuse it.
 *
 * A compact picker, such as jumping to a day, hides its label where the screen around it already says what it is for.
 *
 * @catalogue Fields and choices
 * @instead a bare `<input type="date">`
 */
export function DateField(props: {
  readonly id: string;
  readonly label: string;
  readonly value: string;
  readonly onDate: (value: string) => void;
  /** The last day that can be chosen, such as today for a statement. */
  readonly notAfter?: IsoDate;
  readonly hint?: ComponentChildren;
  readonly error?: string | undefined;
  readonly required?: boolean;
  readonly disabled?: boolean | undefined;
  readonly class?: string;
  /** The label is for screen readers only, where the screen around the picker already says what it is for. */
  readonly labelHidden?: boolean;
}): JSX.Element {
  const { notAfter } = props;
  const late = isLateDate(props.value, notAfter);
  return (
    <Field
      id={props.id}
      label={props.label}
      labelHidden={props.labelHidden === true}
      hint={props.hint}
      error={
        props.error ?? (late && notAfter !== undefined ? `Choose ${formatDateLong(notAfter)} or earlier.` : undefined)
      }
      {...(props.class === undefined ? {} : { class: props.class })}
    >
      {(control) => (
        <input
          {...control}
          type="date"
          value={props.value}
          max={notAfter}
          required={props.required}
          disabled={props.disabled}
          onInput={(event) => {
            props.onDate(event.currentTarget.value);
          }}
        />
      )}
    </Field>
  );
}
