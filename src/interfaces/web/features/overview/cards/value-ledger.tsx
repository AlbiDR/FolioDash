import type { JSX } from "preact";
import type { EuroCents } from "../../../../../core/values/money";
import { Percent, Signed } from "../parts";

/**
 * The ledger under a value card's figure (portfolio-mobile-redesign.md, Portfolio value card): every amount starts on
 * one shared edge and every percentage on a second one. Shared by the Portfolio value card and a fund's Fund value
 * card, so the two read as one card at every width.
 */

/** One row of the ledger: its label, then an amount and a percentage, each on its own shared edge. */
export function LedgerRow(props: {
  readonly label: string;
  readonly kind: "invested" | "gain" | "month" | "fact";
  readonly children: JSX.Element | JSX.Element[];
}): JSX.Element {
  return (
    <div class={`value-ledger-row value-ledger-${props.kind}`}>
      <dt>{props.label}</dt>
      {props.children}
    </div>
  );
}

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

/** A row that states one fact in words or a key and a figure, such as a share or an identifier. */
export function FactRow(props: { readonly label: string; readonly children: JSX.Element | string }): JSX.Element {
  return (
    <LedgerRow label={props.label} kind="fact">
      <dd class="value-ledger-fact-figure">{props.children}</dd>
    </LedgerRow>
  );
}
