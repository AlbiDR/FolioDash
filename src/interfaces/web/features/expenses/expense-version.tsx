import type { ComponentChildren, JSX } from "preact";
import { EXPENSE_LABELS, type ExpenseAmounts } from "../../../../core/expenses/work-expenses";
import { usePrivacy } from "../../presentation/privacy/privacy";
import { RevealGate } from "../../presentation/privacy/reveal-gate";
import { Button } from "../../shared/controls/actions/button";
import { InlineDisclosure } from "../../shared/controls/disclosure";
import { ExpenseAmount } from "./expense-format";

/**
 * One saved version of a day: its five amounts, and the button that brings them back as a draft. The button is off while
 * the amounts are hidden, because nobody should choose a version whose amounts they cannot see.
 */
export function ExpenseVersion(props: {
  readonly summary: ComponentChildren;
  readonly amounts: ExpenseAmounts;
  /** The words of the button. */
  readonly action: string;
  /** A save is running or unresolved, so nothing on the screen may change the draft. */
  readonly locked: boolean;
  /** Any other reason these amounts cannot be used now. */
  readonly blocked?: boolean;
  readonly class?: string;
  readonly onUse: () => void;
}): JSX.Element {
  const hidden = usePrivacy();
  return (
    <InlineDisclosure class={props.class} summary={props.summary}>
      <dl class="facts stacked">
        {EXPENSE_LABELS.map((label, field) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>
              <ExpenseAmount compact cents={props.amounts[field] ?? null} empty="Blank" />
            </dd>
          </div>
        ))}
      </dl>
      <RevealGate disabled={props.locked}>
        {(gated) => (
          <Button {...gated} disabled={hidden || props.locked || props.blocked === true} onClick={props.onUse}>
            {props.action}
          </Button>
        )}
      </RevealGate>
    </InlineDisclosure>
  );
}
