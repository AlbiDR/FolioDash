import type { JSX } from "preact";
import { RangeSelector } from "../../ui/range-selector";
import "./yes-or-no.css";

const ANSWERS = [
  { id: "yes", label: "Yes" },
  { id: "no", label: "No" },
] as const;

/**
 * The answer to a question of yes or no, in the track that every choice of the app is made in. Neither is chosen while
 * `value` is "". The question stands above it, as a fieldset legend or a sentence, and `question` names the pair for a screen
 * reader. What an answer means or goes on to ask comes after it, once it is given.
 *
 * @catalogue Fields and choices
 * @instead radio buttons, or two answers that are sentences
 */
export function YesOrNo(props: {
  readonly question: string;
  readonly value: "yes" | "no" | "";
  readonly onAnswer: (answer: "yes" | "no") => void;
}): JSX.Element {
  return (
    <div class="yes-or-no">
      <RangeSelector label={props.question} options={ANSWERS} value={props.value} onChange={props.onAnswer} />
    </div>
  );
}
