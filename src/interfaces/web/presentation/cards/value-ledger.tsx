import type { ComponentChildren, JSX } from "preact";
import type { EuroCents } from "../../../../core/values/money";
import { Stratum, type StratumStep } from "../../shared/controls/cards/stratum";
import { LengthStages, type StagedWords } from "../../shared/ui/words/length-stages";
import { Percent, Signed } from "../figures/signed-figures";
import "./value-ledger.css";

/**
 * The rows of figures on the deep card (portfolio-mobile-redesign.md, Portfolio value card): every amount ends on one
 * shared edge and every percentage on a second one, through all the bands the ledger holds. Put a `LedgerBand` in it
 * for each group of figures.
 *
 * @catalogue Amounts and privacy
 * @instead a list of labels and amounts on the deep card with columns of its own
 */
export function ValueLedger(props: { readonly class?: string; readonly children: ComponentChildren }): JSX.Element {
  return <div class={props.class === undefined ? "value-ledger" : `value-ledger ${props.class}`}>{props.children}</div>;
}

/**
 * Facts that stand close together inside a band that also holds words: counts, or a total by category. Its children are
 * `FactRow`s.
 *
 * @catalogue Amounts and privacy
 * @instead a list of labels and figures on the deep card
 */
export function FactList(props: { readonly children: ComponentChildren }): JSX.Element {
  return <dl class="value-ledger fact-list">{props.children}</dl>;
}

/** One group of rows in the ledger: a band of the card. */
export function LedgerBand(props: {
  readonly step: Exclude<StratumStep, 0>;
  /** The rows have a little room above and below them: a band of more than one row, or of small ones. */
  readonly roomy?: boolean;
  readonly children: ComponentChildren;
}): JSX.Element {
  return (
    <Stratum as="dl" step={props.step} class={props.roomy === true ? "ledger-band ledger-band-roomy" : "ledger-band"}>
      {props.children}
    </Stratum>
  );
}

/**
 * One row of the ledger: its label, then an amount and a percentage, each on its own shared edge. `gain` is the
 * strongest row; `part` is one of the parts the row above it is made of, set in under it. A label in Length Stages can be
 * given the names of the rows it stands with as `beside`, so they change length together.
 */
export function LedgerRow(props: {
  readonly label: StagedWords;
  readonly beside?: readonly StagedWords[];
  readonly kind: "invested" | "gain" | "part" | "month" | "fact";
  readonly children: JSX.Element | JSX.Element[];
}): JSX.Element {
  return (
    <div class={`value-ledger-row value-ledger-${props.kind}`}>
      <dt>
        {typeof props.label === "string" ? (
          props.label
        ) : (
          <LengthStages words={props.label} beside={props.beside ?? []} />
        )}
      </dt>
      {props.children}
    </div>
  );
}

/** A change as an amount and a percentage: the two figures of a ledger row. */
export function ChangeFigures(props: {
  readonly cents: EuroCents | null;
  readonly ratio: number | null;
}): JSX.Element[] {
  return [
    <dd key="amount" class="value-ledger-amount">
      <Signed cents={props.cents} />
    </dd>,
    <dd key="percent" class="value-ledger-percent">
      <Percent ratio={props.ratio} signed />
    </dd>,
  ];
}

/** A row that states one fact in words or a key and a figure, such as a share or a count. */
export function FactRow(props: { readonly label: StagedWords; readonly children: JSX.Element | string }): JSX.Element {
  return (
    <LedgerRow label={props.label} kind="fact">
      <dd class="value-ledger-fact-figure">{props.children}</dd>
    </LedgerRow>
  );
}
