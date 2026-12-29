import type { JSX } from "preact";
import { useState } from "preact/hooks";
import { parseTypedAmount } from "../../../../../core/values/money";
import { AmountField } from "../../../presentation/amount-field";
import { MASK } from "../../../presentation/privacy/privacy-choice";
import { usePrivacy } from "../../../presentation/privacy/privacy";
import { Button } from "../../../shared/controls/actions/button";
import { Presence } from "../../../shared/ui/presence";
import { ShowWhen } from "../../../shared/ui/show-when";
import { isUnreadableFigure, typedAmount } from "../../../presentation/figures/italian-decimal";
import { ShareCount } from "../shares/share-count";
import { priceWords, readable } from "../shares/share-words";
import { type CardState, FundFoot, worthNothing } from "./fund-foot";
import type { EntryReading, HeldDraft, HeldEntry } from "./held-fund";

/**
 * A fund nothing happened in: only its value is asked, because its shares are the ones it had. A count can be added where
 * none is known yet, and one that is known is never offered for a change.
 */
export function ValueRow(
  props: CardState & {
    readonly entry: HeldEntry;
    readonly reading: EntryReading;
    readonly since: string;
    readonly onChange: (patch: Partial<HeldDraft>) => void;
    /** The value is 0,00 because the fund is gone. */
    readonly onSoldAll: () => void;
    readonly focusAfterRender: (id: string) => void;
  },
): JSX.Element {
  const { entry, reading, problem, onChange } = props;
  const { id, fund } = entry;
  const hidden = usePrivacy();
  const [opened, setOpened] = useState(false);
  const known = readable(entry.position.shares);
  const adding = known === null && (opened || entry.shares.trim() !== "");
  const typed = entry.amount.trim() !== "";
  const value = typed ? parseTypedAmount(entry.amount) : entry.before;
  const price = priceWords(entry, reading, value);
  const told = (typed && reading.result !== null) || (adding && !isUnreadableFigure(entry.shares) && price !== null);
  return (
    <div class="value-row" role="group" aria-labelledby={`${id}-name`} inert={props.leaving}>
      <p class="value-row-fund">
        <strong id={`${id}-name`} data-travels={fund.isin}>
          {fund.name}
        </strong>{" "}
        <span class="hint">{known === null ? "Shares not known yet" : `${hidden ? MASK : known} shares`}</span>
      </p>
      <AmountField
        id={`${id}-value`}
        label={`${fund.name}, worth ${props.when}`}
        labelHidden
        placeholder={typedAmount(entry.before)}
        value={entry.amount}
        onInput={(amount) => {
          onChange({ amount });
        }}
        error={problem("amount")}
      />
      <ShowWhen value={told}>
        {() => (
          <FundFoot
            words={reading.result === null ? (price ?? "") : `Gain since ${props.since}`}
            result={reading.result}
            price={reading.result === null ? null : price}
          />
        )}
      </ShowWhen>
      <ShowWhen value={worthNothing(entry.amount)}>
        <div class="value-row-gone">
          <p class="hint">At 0,00 the fund stays in your list. If it is gone, say so.</p>
          <Button
            level="quiet"
            aria-label={`I sold all of ${fund.name}`}
            onClick={() => {
              props.focusAfterRender(`${id}-out`);
              props.onSoldAll();
            }}
          >
            I sold all of it
          </Button>
        </div>
      </ShowWhen>
      {known === null && (
        <>
          <Presence show={!adding}>
            <Button
              level="quiet"
              class="value-row-add"
              aria-label={`Add the shares of ${fund.name}`}
              onClick={() => {
                props.focusAfterRender(`${id}-shares`);
                setOpened(true);
              }}
            >
              Add shares
            </Button>
          </Presence>
          <Presence show={adding}>
            <ShareCount
              id={id}
              label="Shares you have"
              had={null}
              shares={entry.shares}
              cost={entry.cost}
              average={null}
              withAverage
              doubt={null}
              errors={{ shares: problem("shares"), cost: problem("cost") }}
              onChange={(patch) => {
                // A box that is open because of what it held stays open while that is typed anew.
                setOpened(true);
                onChange(patch);
              }}
            />
          </Presence>
        </>
      )}
    </div>
  );
}
