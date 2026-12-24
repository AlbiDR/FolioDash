import type { ComponentChildren, JSX } from "preact";
import { Amount } from "../../../presentation/privacy/privacy";
import type { EuroCents } from "../../../../../core/values/money";
import { Percent, Signed } from "../parts";
import { Card } from "../../../shared/controls/cards/card";

/**
 * The ledger under a value card's figure (portfolio-mobile-redesign.md, Portfolio value card): every amount starts on
 * one shared edge and every percentage on a second one. Shared by the Portfolio value, Fund value and Statement
 * cards, so they read as one card at every width.
 */

/** One row of the ledger: its label, then an amount and a percentage, each on its own shared edge. */
export function LedgerRow(props: {
  readonly label: string;
  readonly kind: "invested" | "gain" | "part" | "month" | "fact";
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

/**
 * A value card: its title with what it is of (a date, a count) on the same line, the value, then the ledger, which
 * always opens with Net invested and the gain, so the Portfolio value, Fund value and Statement cards read as one
 * card. `rows` add to the ledger and `children` follow it: the card's one action or collapsed row.
 */
export function ValueCard(props: {
  readonly headingId: string;
  readonly title: string;
  /** Each part is written after a middle dot; an empty list writes nothing. */
  readonly context: readonly ComponentChildren[];
  readonly class: string;
  readonly value: EuroCents | null;
  readonly invested: EuroCents | null;
  readonly gain: { readonly label: string; readonly cents: EuroCents | null; readonly ratio: number | null };
  readonly rows?: ComponentChildren;
  /** Drawn before the title, such as a cue that restarts when the card shows another month. */
  readonly lead?: ComponentChildren;
  /** A small line under the title that says which thing the card is of, such as a fund's ISIN; never a figure. */
  readonly identity?: ComponentChildren;
  readonly children?: ComponentChildren;
}): JSX.Element {
  return (
    <Card class={`hero value-card ${props.class}`}>
      {props.lead}
      <h2 id={props.headingId} class="value-card-title">
        {props.title}
        {props.context.length > 0 && (
          <span class="value-card-context">{props.context.map((part) => [" · ", part])}</span>
        )}
      </h2>
      {props.identity !== undefined && <p class="value-card-identity">{props.identity}</p>}
      <p class="hero-value">
        <Amount cents={props.value} />
      </p>
      <dl class="value-ledger hero-gain">
        <LedgerRow label="Net invested" kind="invested">
          <dd class="value-ledger-amount">
            <Amount cents={props.invested} />
          </dd>
        </LedgerRow>
        <LedgerRow label={props.gain.label} kind="gain">
          <ChangeFigures cents={props.gain.cents} ratio={props.gain.ratio} />
        </LedgerRow>
        {props.rows}
      </dl>
      {props.children}
    </Card>
  );
}
