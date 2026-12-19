import type { JSX } from "preact";
import type { LedgerState } from "../../../../core/portfolio/ledger";
import { formatDateLong } from "../../../../core/values/iso-date";
import { countOf } from "../../presentation/count-text";
import { RowLink } from "../../shared/controls/row-link";

/** How many of the newest statements the list names; the rest are one row away, on Month by month. */
const SHOWN = 6;

/**
 * The statements already saved to the connected spreadsheet, newest first, so a person can see what is there before
 * adding another. It names dates and fund counts only; every figure stays on Month by month.
 */
export function SavedStatements(props: { readonly ledger: LedgerState }): JSX.Element | null {
  const { snapshots } = props.ledger;
  if (snapshots.length === 0) return null;
  const newest = snapshots.slice(-SHOWN).reverse();
  return (
    <section class="card saved-statements" aria-labelledby="saved-statements-heading">
      <h2 id="saved-statements-heading" class="card-title">
        Saved statements
      </h2>
      <p class="card-subtitle">{countOf(snapshots.length, "statement")} in your spreadsheet, newest first.</p>
      <ul class="saved-statements-list">
        {newest.map((snapshot) => (
          <li key={snapshot.date}>
            <span>{formatDateLong(snapshot.date)}</span>
            <span class="saved-statements-funds">{countOf(Object.keys(snapshot.holdings).length, "fund")}</span>
          </li>
        ))}
      </ul>
      <RowLink href="#months">Month by month</RowLink>
    </section>
  );
}
