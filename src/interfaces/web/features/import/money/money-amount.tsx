import type { JSX } from "preact";
import { useId } from "preact/hooks";
import { subtractCents } from "../../../../../core/values/money";
import { AmountField } from "../../../presentation/amount-field";
import { Signed } from "../../../presentation/figures/signed-figures";
import { ShowWhen } from "../../../shared/ui/show-when";
import { type Answer, amount } from "../cash-answers";
import { FOUND_TEXT, offeredAnswer, unusable } from "./found-money";
import type { FundMoney } from "./money-plan";
import { ShareWords } from "./share-words";

const NEEDED = "Needed: without it, everything would look like gain. Enter 0 only if you paid nothing.";

/** One fund with one amount: what was put in at the start, or what a changed share count stands for (FD-040). */
export function MoneyAmount(props: {
  readonly fund: FundMoney;
  /** The person tried to go on without it. */
  readonly refused: boolean;
  readonly onAnswer: (key: string, patch: Partial<Answer>) => void;
}): JSX.Element {
  const { row, found, answer, error, key } = props.fund;
  const id = useId();
  const field = row.detected === "Opening" ? "opening" : found.move?.kind === "more" ? "moneyIn" : "moneyOut";
  const typed = answer[field];
  const wrong = unusable(typed);
  const known = offeredAnswer(row, found)[field] !== undefined;
  const hint = {
    opening: known ? undefined : NEEDED,
    moneyIn: known ? FOUND_TEXT.added : FOUND_TEXT.addedUnknown,
    moneyOut: FOUND_TEXT.received,
  }[field];
  const paid = row.detected === "Opening" && !wrong ? amount(typed) : null;
  const gain = paid === null ? null : subtractCents(row.value, paid);
  return (
    <div class="money-amount" role="group" aria-labelledby={`${id}-name`}>
      <div>
        <p id={`${id}-name`} class="money-amount-name">
          {row.name}
        </p>
        <ShareWords found={found} />
      </div>
      <AmountField
        id={`${id}-amount`}
        label={{ opening: "Money you have put in so far", moneyIn: "Money added", moneyOut: "Money received" }[field]}
        value={typed}
        {...(hint === undefined ? {} : { hint })}
        error={wrong || props.refused ? error : undefined}
        onInput={(value) => {
          props.onAnswer(key, { [field]: value });
        }}
      />
      <ShowWhen value={gain === null ? null : { gain }}>
        {(result) => (
          <dl class="facts stacked">
            <div>
              <dt>Your gain so far</dt>
              <dd>
                <Signed cents={result.gain} />
              </dd>
            </div>
          </dl>
        )}
      </ShowWhen>
    </div>
  );
}
