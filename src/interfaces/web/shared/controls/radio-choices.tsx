import type { JSX } from "preact";

/**
 * The radio buttons for one answer. Each button sits inside one label with its words after it, so pressing the words
 * chooses it. `value` is the answer so far ("" before any), and choosing reports the chosen value. The question itself
 * stays with the caller, as a fieldset legend or the paragraph before the buttons.
 *
 * @catalogue Fields and choices
 * @instead radio buttons written one by one
 */
export function RadioChoices<Value extends string>(props: {
  readonly name: string;
  readonly value: Value | "";
  readonly choices: readonly (readonly [value: Value, label: string])[];
  readonly onChoose: (value: Value) => void;
}): JSX.Element {
  return (
    <>
      {props.choices.map(([choice, label]) => (
        <label key={choice} class="radio">
          <input
            type="radio"
            name={props.name}
            checked={props.value === choice}
            onChange={() => {
              props.onChoose(choice);
            }}
          />{" "}
          {label}
        </label>
      ))}
    </>
  );
}
