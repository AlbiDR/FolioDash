import type { ComponentChildren, JSX } from "preact";
import { useState } from "preact/hooks";
import { type EuroCents, formatEuro } from "../../../../../core/values/money";
import { AmountField } from "../../../presentation/amount-field";
import { Amount, usePrivacy } from "../../../presentation/privacy/privacy";
import { maskNumbers } from "../../../presentation/privacy/privacy-choice";
import { Signed } from "../../../presentation/signed-figures";
import { Button } from "../../../shared/controls/actions/button";
import { Field } from "../../../shared/controls/field";
import { Presence } from "../../../shared/ui/presence";
import { ShowWhen } from "../../../shared/ui/show-when";
import { OfferedFigure } from "../shares/offered-figure";
import type { SharePosition } from "../shares/share-answers";
import { NamedCard } from "../steps/named-card";
import { FundDraftFields } from "./fund-draft-fields";
import type { EntryPart, EntryReading, FreshDraft, FreshEntry, HeldDraft, HeldEntry } from "./manual-path";

/** An amount as a person types it: no sign for the currency. */
const asTyped = (cents: EuroCents): string => formatEuro(cents).replace("€", "");

interface CardProps {
  readonly reading: EntryReading;
  /** The step was refused, so each part says what is wrong with it. */
  readonly refused: boolean;
  /** The fund was taken out and is fading. */
  readonly leaving: boolean;
  /** "now", or the day the values are from when that is not today. */
  readonly when: string;
}
const errorsOf = (props: CardProps) => (part: EntryPart) => ({
  error: props.refused && !props.leaving ? props.reading.problems[part] : undefined,
});

/** The share count and what one cost. Both may stay empty, and say what that means. */
function ShareFields(props: {
  readonly id: string;
  readonly fund: string;
  readonly shares: string;
  readonly cost: string;
  readonly before: SharePosition;
  /** Money moved, so what the last statement listed is only offered, never kept. */
  readonly asked: EntryReading["asks"];
  readonly withCost: boolean;
  readonly errors: ReturnType<typeof errorsOf>;
  readonly onChange: (patch: { readonly shares?: string; readonly cost?: string }) => void;
}): JSX.Element {
  const { id, before, asked } = props;
  const hidden = usePrivacy();
  const kept = (part: "shares" | "cost"): string => (asked[part] ? "" : (before[part] ?? ""));
  return (
    <div class="manual-shares">
      <Field
        id={`${id}-shares`}
        label="Shares (optional)"
        hint={
          asked.shares
            ? "How many you have after this. Left empty, this date shows no value per share."
            : before.shares === null
              ? "How many you have, for example 12,5. It adds the value per share."
              : "Left empty, it stays as on the last statement."
        }
        note={
          <ShowWhen value={asked.shares && props.shares.trim() === "" ? before.shares : null}>
            {(count) => (
              <OfferedFigure
                before="Last statement:"
                figure={count}
                label={`Use it: the shares of ${props.fund} on the last statement`}
                onUse={() => {
                  document.getElementById(`${id}-shares`)?.focus();
                  props.onChange({ shares: count });
                }}
              />
            )}
          </ShowWhen>
        }
        {...props.errors("shares")}
      >
        {(control) => (
          <input
            {...control}
            type="text"
            inputMode="decimal"
            autoComplete="off"
            placeholder={hidden ? maskNumbers(kept("shares")) : kept("shares")}
            value={props.shares}
            onInput={(event) => {
              props.onChange({ shares: event.currentTarget.value });
            }}
          />
        )}
      </Field>
      <Presence show={props.withCost}>
        <AmountField
          id={`${id}-cost`}
          label="Cost per share, optional"
          hint={
            asked.cost
              ? "Your average for one share, after what you added."
              : "What one share cost you on average, for example 45,67."
          }
          placeholder={kept("cost")}
          value={props.cost}
          onInput={(cost) => {
            props.onChange({ cost });
          }}
          {...props.errors("cost")}
        />
      </Presence>
    </div>
  );
}

/** The last line of a card: what the figures typed in it mean. */
function CardFoot(props: {
  readonly words: string;
  readonly result: EuroCents | null;
  readonly children?: ComponentChildren;
}) {
  return (
    <div class="manual-fund-foot">
      <span class="manual-fund-result">{props.words}</span>
      {props.result !== null && <Signed cents={props.result} />}
      {props.children}
    </div>
  );
}

/** A fund of the last statement: first what moved in it, if anything did, then what it is worth. */
export function HeldCard(
  props: CardProps & {
    readonly entry: HeldEntry;
    /** The day of the last statement, in short. */
    readonly since: string;
    readonly onChange: (patch: Partial<HeldDraft>) => void;
    readonly onSold: () => void;
    readonly focusAfterRender: (id: string) => void;
  },
): JSX.Element {
  const { entry, reading, since, when, onChange, focusAfterRender } = props;
  const { id, fund, moved } = entry;
  const sold = moved && entry.sold;
  const error = errorsOf(props);
  const [opened, setOpened] = useState(false);
  const { asks, problems, samePrice, result } = reading;
  const typedShares = entry.shares.trim() !== "" || entry.cost.trim() !== "";
  const shares = opened || typedShares || asks.shares || asks.cost;
  const untouched = !moved && entry.amount.trim() === "";
  const soldAll = (
    <Button
      level="quiet"
      class="manual-inline"
      aria-label={`I sold all of ${fund.name}`}
      onClick={() => {
        focusAfterRender(`${id}-received`);
        props.onSold();
      }}
    >
      I sold all of it
    </Button>
  );
  return (
    <NamedCard class="manual-fund" name={fund.name} data-same={untouched ? "true" : undefined} inert={props.leaving}>
      <p class="hint">
        <Amount cents={entry.before} /> on {since}
      </p>
      <Presence show={sold}>
        <div class="manual-part">
          <AmountField
            id={`${id}-received`}
            label="Total you received"
            hint="Everything paid to you, not just the profit."
            value={entry.takenOut}
            onInput={(takenOut) => {
              onChange({ takenOut });
            }}
            {...error("takenOut")}
          />
          <Button
            level="quiet"
            class="manual-inline"
            aria-label={`I still hold some of ${fund.name}`}
            onClick={() => {
              focusAfterRender(`${id}-out`);
              onChange({ sold: false });
            }}
          >
            I still hold some of it
          </Button>
        </div>
      </Presence>
      <Presence show={moved && !sold}>
        <div class="manual-part">
          <div class="manual-money">
            <AmountField
              id={`${id}-added`}
              label="Added"
              value={entry.added}
              onInput={(added) => {
                onChange({ added });
              }}
              {...error("added")}
            />
            <AmountField
              id={`${id}-out`}
              label="Taken out"
              describedBy={`${id}-out-help`}
              value={entry.takenOut}
              onInput={(takenOut) => {
                onChange({ takenOut });
              }}
              {...error("takenOut")}
            />
          </div>
          <p id={`${id}-out-help`} class="hint">
            Taken out is everything you received, not just the profit.
          </p>
          {soldAll}
        </div>
      </Presence>
      <Presence show={!sold}>
        <div class="manual-part">
          <AmountField
            id={`${id}-value`}
            label={`Worth ${when}`}
            placeholder={moved ? "" : asTyped(entry.before)}
            value={entry.amount}
            onInput={(amount) => {
              onChange({ amount });
            }}
            note={
              <ShowWhen value={entry.amount.trim() === "" ? samePrice : null}>
                {(cents) => (
                  <OfferedFigure
                    figure={asTyped(cents)}
                    after="if the price is the same"
                    label={`Use it: what ${fund.name} is worth if its price is the same`}
                    onUse={() => {
                      document.getElementById(`${id}-value`)?.focus();
                      onChange({ amount: asTyped(cents) });
                    }}
                  />
                )}
              </ShowWhen>
            }
            {...error("amount")}
          />
          <ShowWhen value={worthNothing(entry.amount)}>
            <div class="manual-part">
              <p class="hint">At 0,00 the fund stays in your list. If you do not have it any more, say so.</p>
              {!moved && soldAll}
            </div>
          </ShowWhen>
          <Presence show={shares}>
            <ShareFields
              id={id}
              fund={fund.name}
              shares={entry.shares}
              cost={entry.cost}
              before={entry.position}
              asked={asks}
              withCost={!moved || opened || asks.cost || entry.cost.trim() !== ""}
              errors={error}
              onChange={onChange}
            />
          </Presence>
        </div>
      </Presence>
      <CardFoot
        words={
          result === null
            ? problems.added !== undefined || problems.takenOut !== undefined
              ? "Enter the amount to see what changed"
              : "Enter the value to see what changed"
            : untouched
              ? `No change since ${since}`
              : `Gain since ${since}`
        }
        result={untouched ? null : result}
      >
        {!sold && !shares && (
          <Button
            level="quiet"
            aria-label={`Shares of ${fund.name}`}
            onClick={() => {
              focusAfterRender(`${id}-shares`);
              setOpened(true);
            }}
          >
            Shares
          </Button>
        )}
      </CardFoot>
    </NamedCard>
  );
}

const worthNothing = (text: string): boolean => /^0+(,0{1,2})?$/.test(text.trim());

/** A fund the portfolio does not hold: what it is called, what was put in and what it is worth. */
export function FreshCard(
  props: CardProps & {
    readonly entry: FreshEntry;
    /** No statement comes before, so what was put in is everything so far. */
    readonly first: boolean;
    readonly onChange: (patch: Partial<FreshDraft>) => void;
    /** Left out where the fund is the only thing on the page. */
    readonly onRemove?: () => void;
    readonly focusAfterRender: (id: string) => void;
  },
): JSX.Element {
  const { entry, reading, first, onChange } = props;
  const { id } = entry;
  const error = errorsOf(props);
  const [opened, setOpened] = useState(false);
  const shares = opened || entry.shares.trim() !== "" || entry.cost.trim() !== "";
  const name = entry.name.trim() || entry.title.toLowerCase();
  return (
    <NamedCard class="manual-fund" name={entry.title} inert={props.leaving}>
      <FundDraftFields
        ids={{ name: `${id}-name`, isin: `${id}-isin` }}
        name={entry.name}
        isin={entry.isin}
        marks={{ name: error("name"), isin: error("isin") }}
        leaving={props.leaving}
        onChange={(part, value) => {
          onChange({ [part]: value });
        }}
      />
      <AmountField
        id={`${id}-paid`}
        label={first ? "Money you have put in so far" : "Money you put in"}
        hint={
          first
            ? "Everything you paid in, minus anything you took out."
            : "Include money switched in from another fund."
        }
        value={entry.paid}
        onInput={(paid) => {
          onChange({ paid });
        }}
        {...error("paid")}
      />
      <AmountField
        id={`${id}-value`}
        label={`Worth ${props.when}`}
        value={entry.amount}
        onInput={(amount) => {
          onChange({ amount });
        }}
        {...error("amount")}
      />
      <Presence show={shares}>
        <ShareFields
          id={id}
          fund={name}
          shares={entry.shares}
          cost={entry.cost}
          before={{ shares: null, cost: null }}
          asked={reading.asks}
          withCost
          errors={error}
          onChange={onChange}
        />
      </Presence>
      <CardFoot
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
            aria-label={`Shares of ${name}`}
            onClick={() => {
              props.focusAfterRender(`${id}-shares`);
              setOpened(true);
            }}
          >
            Shares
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
