import type { JSX, RefObject } from "preact";
import { useId, useState } from "preact/hooks";
import type { ReviewCategory } from "../../../../../applications/import/import-model";
import { Amount } from "../../../presentation/privacy/privacy";
import { YesOrNo } from "../../../shared/controls/choices/yes-or-no";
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
  /** The person tried to go on without agreeing. */
  readonly refused: boolean;
  readonly locked: boolean;
  /** For a screen that moves the focus to the question. */
  readonly questionRef?: RefObject<HTMLFieldSetElement | null>;
}): JSX.Element {
  const error = useId();
  /** "No" agrees to nothing, so the screen only hears that it was not agreed. What to do then is said here. */
  const [kept, setKept] = useState(false);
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
      <fieldset
        ref={props.questionRef ?? null}
        class="choice"
        disabled={props.locked}
        aria-invalid={missing ? "true" : undefined}
        aria-describedby={missing ? error : undefined}
      >
        <legend>Leave it out of your portfolio?</legend>
        <p class="hint">Choose No if this money is part of your investments.</p>
        <YesOrNo
          question="Leave it out of your portfolio?"
          value={props.checked ? "yes" : kept ? "no" : ""}
          onAnswer={(answer) => {
            setKept(answer === "no");
            props.onCheck(answer === "yes");
          }}
        />
        <ShowWhen value={props.checked}>
          <p>You can go on. Your portfolio value will not include this money.</p>
        </ShowWhen>
        <ShowWhen value={kept && !props.checked}>
          <p>Then do not save this file. Enter the values by hand and add this money as a fund.</p>
        </ShowWhen>
        <ShowWhen value={missing}>
          <LiveStatus id={error} class="field-error" urgent>
            {kept ? "This file can only be saved without this money." : "Choose an answer to continue."}
          </LiveStatus>
        </ShowWhen>
      </fieldset>
    </Notice>
  );
}
