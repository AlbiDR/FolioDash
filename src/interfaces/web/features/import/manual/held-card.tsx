import type { JSX } from "preact";
import { parseItalianAmount } from "../../../../../core/values/money";
import { AmountField } from "../../../presentation/amount-field";
import { Amount } from "../../../presentation/privacy/privacy";
import { LiveStatus } from "../../../shared/controls/live-status";
import { Presence } from "../../../shared/ui/presence";
import { RangeSelector } from "../../../shared/ui/range-selector";
import { ShowWhen } from "../../../shared/ui/show-when";
import { priceWords } from "../shares/share-words";
import { ShareCount } from "../shares/share-count";
import { NamedCard } from "../steps/named-card";
import { type CardState, FundFoot, worthNothing } from "./fund-foot";
import { boxesOf, type EntryReading, happenedTo, type HeldDraft, type HeldEntry } from "./held-fund";

const USUAL = [
  { id: "bought", label: "Bought" },
  { id: "sold", label: "Sold" },
  { id: "soldAll", label: "Sold all" },
  { id: "other", label: "Other" },
] as const;

/** The three rare things, and what each one means once it is chosen. */
const RARE = [
  { id: "paidOut", label: "Got cash", means: "A payout. Your shares stayed the same." },
  { id: "freeShares", label: "Got shares", means: "A payout that became shares, or a split. No money moved." },
  { id: "both", label: "Both", means: "You bought and sold since the last statement." },
] as const;
const RARE_KINDS = "A payout, a split, or buying and selling in one go.";

/**
 * A ticked fund: first what happened to it, then only the figures that belong to that. Nothing is chosen for the person,
 * and what they typed before a change of mind is still there when they change it back.
 */
export function HeldCard(
  props: CardState & {
    readonly entry: HeldEntry;
    readonly reading: EntryReading;
    /** The day of the last statement, in short. */
    readonly since: string;
    readonly onChange: (patch: Partial<HeldDraft>) => void;
  },
): JSX.Element {
  const { entry, reading, since, problem, onChange } = props;
  const { id, fund } = entry;
  const happened = happenedTo(entry);
  const boxes = boxesOf(entry);
  const open = problem("happened");
  const price = priceWords(entry, reading, happened === "soldAll" ? null : parseItalianAmount(entry.amount));
  return (
    <NamedCard class="manual-fund" name={<span data-travels={fund.isin}>{fund.name}</span>} inert={props.leaving}>
      <p class="hint">
        <Amount cents={entry.before} /> on {since}
      </p>
      <fieldset
        class="choice manual-happened"
        aria-invalid={open === undefined ? undefined : "true"}
        aria-describedby={open === undefined ? undefined : `${id}-happened`}
      >
        <legend class="visually-hidden">What did you do with {fund.name}?</legend>
        <RangeSelector
          label={`What did you do with ${fund.name}?`}
          options={USUAL}
          value={entry.happened}
          onChange={(said) => {
            onChange({ happened: said });
          }}
        />
        <Presence show={entry.happened === "other"}>
          <div class="manual-rare">
            <RangeSelector
              label={`What else happened to ${fund.name}?`}
              options={RARE}
              value={entry.other}
              onChange={(other) => {
                onChange({ other });
              }}
            />
            <p class="hint">{RARE.find((rare) => rare.id === entry.other)?.means ?? RARE_KINDS}</p>
          </div>
        </Presence>
        <ShowWhen value={open}>
          {(words) => (
            <LiveStatus id={`${id}-happened`} class="field-error" urgent>
              {words}
            </LiveStatus>
          )}
        </ShowWhen>
      </fieldset>
      <Presence show={boxes.added}>
        <AmountField
          id={`${id}-added`}
          label="You paid"
          hint="With fees, if there were any."
          value={entry.added}
          onInput={(added) => {
            onChange({ added });
          }}
          error={problem("added")}
        />
      </Presence>
      <Presence show={boxes.takenOut}>
        <AmountField
          id={`${id}-out`}
          label="You received"
          hint="The whole amount, not only the profit."
          value={entry.takenOut}
          onInput={(takenOut) => {
            onChange({ takenOut });
          }}
          error={problem("takenOut")}
        />
      </Presence>
      <Presence show={boxes.amount}>
        <AmountField
          id={`${id}-value`}
          label={`Worth ${props.when}`}
          value={entry.amount}
          onInput={(amount) => {
            onChange({ amount });
          }}
          note={
            <ShowWhen value={worthNothing(entry.amount)}>
              <p class="hint">At 0,00 the fund stays in your list. If it is gone, press Sold all.</p>
            </ShowWhen>
          }
          error={problem("amount")}
        />
      </Presence>
      <Presence show={boxes.shares}>
        <ShareCount
          id={id}
          label="Shares you have now"
          had={entry.position.shares}
          needed={happened === "freeShares"}
          shares={entry.shares}
          cost={entry.cost}
          average={reading.average}
          spread={happened === "freeShares"}
          withAverage={happened !== "sold"}
          doubt={reading.doubt}
          errors={{ shares: problem("shares"), cost: problem("cost") }}
          onChange={onChange}
        />
      </Presence>
      <FundFoot
        words={
          happened === null
            ? "Waiting for your answer"
            : reading.result === null
              ? "Fill in the amounts"
              : `Gain since ${since}`
        }
        result={reading.result}
        price={reading.result === null ? null : price}
      />
    </NamedCard>
  );
}
