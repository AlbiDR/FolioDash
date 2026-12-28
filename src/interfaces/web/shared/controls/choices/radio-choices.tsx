import type { ComponentChildren, JSX } from "preact";
import { AnswerRing } from "../../motion/flow/answer-ring";
import "./answer-boxes.css";

/** One answer: its value, its words, and a quieter line that says what it means. */
export type RadioChoice<Value extends string> = readonly [value: Value, label: string, detail?: string];

interface ChoicesProps<Value extends string> {
  readonly name: string;
  readonly value: Value | "";
  readonly choices: readonly RadioChoice<Value>[];
  readonly onChoose: (value: Value) => void;
}

function Answer<Value extends string>(
  props: Pick<ChoicesProps<Value>, "name" | "value" | "onChoose"> & { readonly choice: RadioChoice<Value> },
): JSX.Element {
  const [choice, label, detail] = props.choice;
  return (
    <label class="radio">
      <input
        type="radio"
        name={props.name}
        checked={props.value === choice}
        onChange={() => {
          props.onChoose(choice);
        }}
      />{" "}
      {detail === undefined ? (
        label
      ) : (
        <span class="answer-words">
          <span>{label}</span> <span class="hint">{detail}</span>
        </span>
      )}
    </label>
  );
}

/**
 * The radio buttons for one answer. Each button sits inside one label with its words after it, so pressing the words
 * chooses it. `value` is the answer so far ("" before any), and choosing reports the chosen value. The question itself
 * stays with the caller, as a fieldset legend or the paragraph before the buttons.
 *
 * @catalogue Fields and choices
 * @instead radio buttons written one by one
 */
export function RadioChoices<Value extends string>(props: ChoicesProps<Value>): JSX.Element {
  return (
    <>
      {props.choices.map((choice) => (
        <Answer key={choice[0]} {...props} choice={choice} />
      ))}
    </>
  );
}

/**
 * The answers to a question that a whole step hangs on, each in a box of its own as wide as the sheet, so the whole box is
 * the target. The accent edge flows from one box to the next (answer-ring.tsx). They are the same radio buttons as
 * `RadioChoices`, and the question stays with the caller in the same way.
 *
 * `within` is what the last answer goes on to ask. It stands inside that box, and the caller unfolds it.
 *
 * @catalogue Fields and choices
 * @instead radio buttons side by side for a yes or no that decides what comes next
 */
export function AnswerBoxes<Value extends string>(
  props: ChoicesProps<Value> & { readonly within?: ComponentChildren },
): JSX.Element {
  const last = props.choices.length - 1;
  return (
    <div class="answer-boxes">
      {props.choices.map((choice, index) => (
        <div key={choice[0]} class="answer-box">
          <Answer {...props} choice={choice} />
          {index === last && props.within}
        </div>
      ))}
      <AnswerRing chosen={props.choices.findIndex(([value]) => value === props.value)} />
    </div>
  );
}
