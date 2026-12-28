import type { JSX, RefObject } from "preact";
import { useId } from "preact/hooks";
import type { ReviewCategory } from "../../../../../applications/import/import-model";
import { Amount } from "../../../presentation/privacy/privacy";
import { CheckField } from "../../../shared/controls/choices/check-field";
import { LiveStatus } from "../../../shared/controls/live-status";
import { Notice } from "../../../shared/controls/notice";
import { ShowWhen } from "../../../shared/ui/show-when";

/** The categories whose money would be left out without a rule that says so. One worth exactly zero leaves nothing out. */
export function unknownCategories(categories: readonly ReviewCategory[]): readonly ReviewCategory[] {
  return categories.filter((category) => !category.known && category.subtotal !== 0);
}

/** Money in the bank file that FolioDash has no rule for: what it is, and the person's word that it may be left out (FD-037). */
export function LeftOutQuestion(props: {
  readonly categories: readonly ReviewCategory[];
  readonly checked: boolean;
  readonly onCheck: (checked: boolean) => void;
  /** The person tried to go on without answering. */
  readonly refused: boolean;
  readonly locked: boolean;
  readonly inputRef: RefObject<HTMLInputElement | null>;
}): JSX.Element {
  const error = useId();
  const missing = props.refused && !props.checked;
  return (
    <Notice tone="warning" role="region" level={4} title="Some money in this file is not counted">
      <p>
        FolioDash does not know what to do with this part of the bank file, so your portfolio value does not include it.
      </p>
      <dl class="facts stacked">
        {props.categories.map((category) => (
          <div key={category.label}>
            <dt>{category.label}</dt>
            <dd>{category.subtotal === null ? "Amount not readable" : <Amount cents={category.subtotal} />}</dd>
          </div>
        ))}
      </dl>
      <p>If it belongs in your portfolio, do not save this file. Enter the values by hand and add it as a fund.</p>
      <CheckField
        checked={props.checked}
        onCheck={props.onCheck}
        disabled={props.locked}
        inputRef={props.inputRef}
        invalid={missing}
        describedBy={missing ? error : undefined}
      >
        Leave it out of my portfolio
      </CheckField>
      <ShowWhen value={missing}>
        <LiveStatus id={error} class="field-error" urgent>
          Tick the box to continue without this money.
        </LiveStatus>
      </ShowWhen>
    </Notice>
  );
}
