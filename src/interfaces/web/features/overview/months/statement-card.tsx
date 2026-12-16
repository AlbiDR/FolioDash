import type { JSX } from "preact";
import type { StatementLabel } from "../../../../../core/statements/statement-labels";
import type { EuroCents } from "../../../../../core/values/money";
import { Amount } from "../../../presentation/privacy/privacy";
import { CardDisclosure } from "../../../shared/controls/card-disclosure";
import { ChangeFigures, LedgerRow } from "../cards/value-ledger";
import type { OverviewMonth } from "../model/overview-model";
import { comparisonNote, statementName } from "./months-parts";

/**
 * The chosen statement as a value card (portfolio-mobile-redesign.md, Month by month): the Portfolio value card's
 * parts and ledger, titled Statement with its date. Net invested sits under the value, then Total gain, then the month,
 * year to date and year on year changes with their percentages; which statements those were compared with is one
 * collapsed row. Only the confirmation cue restarts with each month; the figures stay mounted and change exactly.
 * Every figure comes from the overview model; nothing here calculates.
 */
export function StatementCard(props: {
  readonly month: OverviewMonth;
  readonly label: StatementLabel | undefined;
  readonly invested: EuroCents | null;
}): JSX.Element {
  const { month } = props;
  const note = comparisonNote(month);
  return (
    <div class="card hero value-card month-summary">
      <span class="month-confirm-cue" key={month.date} aria-hidden="true" />
      <h2 id="statement-heading" class="value-card-title">
        Statement
        <span class="value-card-context">
          {" · "}
          <time dateTime={month.date}>{statementName(month.date, props.label)}</time>
        </span>
      </h2>
      <p class="hero-value">
        <Amount cents={month.value} />
      </p>
      <dl class="value-ledger hero-gain">
        <LedgerRow label="Net invested" kind="invested">
          <dd class="value-ledger-amount">
            <Amount cents={props.invested} />
          </dd>
        </LedgerRow>
        <LedgerRow label="Total gain" kind="gain">
          <ChangeFigures cents={month.gain} ratio={month.gainPercent} />
        </LedgerRow>
        <LedgerRow label="Month on month" kind="month">
          <ChangeFigures cents={month.monthlyGain} ratio={month.monthlyGainPercent} />
        </LedgerRow>
        <LedgerRow label="Year to date" kind="month">
          <ChangeFigures cents={month.yearToDateGain} ratio={month.yearToDatePercent} />
        </LedgerRow>
        <LedgerRow label="Year on year" kind="month">
          <ChangeFigures cents={month.yearOverYearGain} ratio={month.yearOverYearPercent} />
        </LedgerRow>
      </dl>
      {note !== null && (
        <CardDisclosure summary="Compared with which statements">
          <p>{note}</p>
        </CardDisclosure>
      )}
    </div>
  );
}
