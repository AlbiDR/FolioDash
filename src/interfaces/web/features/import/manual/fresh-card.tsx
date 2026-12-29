import type { JSX } from "preact";
import { useState } from "preact/hooks";
import { AmountField } from "../../../presentation/amount-field";
import { Button } from "../../../shared/controls/actions/button";
import { Presence } from "../../../shared/ui/presence";
import { ShareCount } from "../shares/share-count";
import { NamedCard } from "../steps/named-card";
import { FundDraftFields } from "../../../presentation/fund-fields/fund-draft-fields";
import { type CardState, FundFoot } from "./fund-foot";
import type { EntryReading } from "./held-fund";
import type { FreshDraft, FreshEntry } from "./manual-path";

/** A fund the portfolio does not hold: what it is called, what was put in and what it is worth. */
export function FreshCard(
  props: CardState & {
    readonly entry: FreshEntry;
    readonly reading: EntryReading;
    /** No statement comes before, so what was put in is everything so far. */
    readonly first: boolean;
    readonly onChange: (patch: Partial<FreshDraft>) => void;
    /** Left out where the fund is the only thing on the page. */
    readonly onRemove?: () => void;
    readonly focusAfterRender: (id: string) => void;
  },
): JSX.Element {
  const { entry, reading, first, problem, onChange } = props;
  const { id } = entry;
  const [opened, setOpened] = useState(false);
  const shares = opened || entry.shares.trim() !== "";
  const name = entry.name.trim() || entry.title.toLowerCase();
  return (
    <NamedCard class="manual-fund" name={entry.title} inert={props.leaving}>
      <FundDraftFields
        ids={{ name: `${id}-name`, isin: `${id}-isin` }}
        name={entry.name}
        isin={entry.isin}
        marks={{ name: { error: problem("name") }, isin: { error: problem("isin") } }}
        leaving={props.leaving}
        onChange={(part, value) => {
          onChange({ [part]: value });
        }}
      />
      <AmountField
        id={`${id}-paid`}
        label={first ? "Money you have put in so far" : "You paid"}
        hint={
          first
            ? "Everything you paid in, minus anything you took out."
            : "Include money switched in from another fund."
        }
        value={entry.paid}
        onInput={(paid) => {
          onChange({ paid });
        }}
        error={problem("paid")}
      />
      <AmountField
        id={`${id}-value`}
        label={`Worth ${props.when}`}
        value={entry.amount}
        onInput={(amount) => {
          onChange({ amount });
        }}
        error={problem("amount")}
      />
      <Presence show={shares}>
        <ShareCount
          id={id}
          label="Shares you have"
          had={null}
          shares={entry.shares}
          cost={entry.cost}
          average={reading.average}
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
      <FundFoot
        words={
          reading.result === null
            ? "Enter both amounts to see your gain"
            : first
              ? "Your gain so far"
              : "Gain since you bought it"
        }
        result={reading.result}
      />
      <div class="manual-fund-foot">
        {!shares && (
          <Button
            level="quiet"
            class="manual-inline"
            aria-label={`Add the shares of ${name}`}
            onClick={() => {
              props.focusAfterRender(`${id}-shares`);
              setOpened(true);
            }}
          >
            Add shares
          </Button>
        )}
        {props.onRemove !== undefined && (
          <Button level="quiet" aria-label={`Remove ${name} from this entry`} onClick={props.onRemove}>
            Remove fund
          </Button>
        )}
      </div>
    </NamedCard>
  );
}
