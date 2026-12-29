import type { ComponentChildren, JSX } from "preact";
import { Amount } from "../../../presentation/privacy/privacy";
import type { EuroCents } from "../../../../../core/values/money";
import { Card } from "../../../shared/controls/cards/card";
import { Stratum } from "../../../shared/controls/cards/stratum";
import { ChangeFigures, LedgerBand, LedgerRow, ValueLedger } from "../../../presentation/cards/value-ledger";

/**
 * A value card: the deep card, with its title and, on a line of its own, what it is of (a date, a count), the value, then
 * the ledger, which always opens with what was invested and the gain, so the Portfolio value, Fund value and Statement cards
 * read as one card. `gainParts` say what the gain is made of, `rows` are the changes and facts under it, and `children`
 * follow the ledger: the band with the card's one action or row.
 */
export function ValueCard(props: {
  readonly headingId: string;
  readonly title: string;
  /** Parted by a middle dot; an empty list writes nothing. */
  readonly context: readonly ComponentChildren[];
  readonly class: string;
  readonly value: EuroCents | null;
  readonly invested: { readonly label: string; readonly cents: EuroCents | null };
  readonly gain: { readonly label: string; readonly cents: EuroCents | null; readonly ratio: number | null };
  readonly gainParts?: ComponentChildren;
  readonly rows?: ComponentChildren;
  /** Drawn before the title, such as a cue that restarts when the card shows another month. */
  readonly lead?: ComponentChildren;
  /** The card's one control, at the right of its title. */
  readonly control?: ComponentChildren;
  /** A small line under the title that says which thing the card is of, such as a fund's ISIN; never a figure. */
  readonly identity?: ComponentChildren;
  /** What an action on the card answered, right under the ledger in its last band's tint. It takes no room while empty. */
  readonly note?: ComponentChildren;
  readonly children?: ComponentChildren;
}): JSX.Element {
  return (
    <Card look="deep" class={`value-card ${props.class}`}>
      {props.lead}
      <Stratum step={0}>
        <div>
          <h2 id={props.headingId} class="value-card-title">
            <span class="hero-name">{props.title}</span>
            {props.context.length > 0 && (
              <span class="hero-line value-card-context">
                {/* On its own line it needs no dot, but the heading is read as one sentence. */}
                <span class="visually-hidden"> · </span>
                {props.context.map((part, index) => (index === 0 ? part : [" · ", part]))}
              </span>
            )}
          </h2>
          {props.identity !== undefined && <p class="value-card-identity">{props.identity}</p>}
        </div>
        {props.control !== undefined && <div class="value-card-control">{props.control}</div>}
        <p class="hero-value">
          <Amount cents={props.value} />
        </p>
      </Stratum>
      <ValueLedger class="hero-gain">
        <LedgerBand step={1}>
          <LedgerRow label={props.invested.label} kind="invested">
            <dd class="value-ledger-amount">
              <Amount cents={props.invested.cents} />
            </dd>
          </LedgerRow>
        </LedgerBand>
        <LedgerBand step={2} roomy={Boolean(props.gainParts)}>
          <LedgerRow label={props.gain.label} kind="gain">
            <ChangeFigures cents={props.gain.cents} ratio={props.gain.ratio} />
          </LedgerRow>
          {props.gainParts}
        </LedgerBand>
        {props.rows !== undefined && (
          <LedgerBand step={3} roomy>
            {props.rows}
          </LedgerBand>
        )}
      </ValueLedger>
      {props.note !== undefined && (
        <Stratum step={3} class="value-card-note">
          {props.note}
        </Stratum>
      )}
      {props.children}
    </Card>
  );
}
