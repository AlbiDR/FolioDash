import { OpenRow } from "../../../shared/controls/open-row";
import { FixResult } from "../../../presentation/statement-fix/fix-dialog";
import type { useFixing } from "../../../presentation/statement-fix/use-fixing";
import type { JSX } from "preact";
import type { StatementLabel } from "../../../../../core/statements/statement-labels";
import type { EuroCents } from "../../../../../core/values/money";
import { CardDialog } from "../../../shared/controls/dialog/card-dialog";
import { ChangeFigures, LedgerRow } from "../../../presentation/cards/value-ledger";
import { Stratum } from "../../../shared/controls/cards/stratum";
import { ValueCard } from "../cards/value-card";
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
  /** Present where a saved statement can be corrected. */
  readonly fixing?: ReturnType<typeof useFixing> | undefined;
}): JSX.Element {
  const { month } = props;
  const note = comparisonNote(month);
  const fix = props.fixing;
  return (
    <ValueCard
      headingId="statement-heading"
      title="Statement"
      context={[<time dateTime={month.date}>{statementName(month.date, props.label)}</time>]}
      class="month-summary"
      lead={<span class="month-confirm-cue" key={month.date} aria-hidden="true" />}
      value={month.value}
      invested={{ label: "Net invested", cents: props.invested }}
      gain={{ label: "Total gain", cents: month.gain, ratio: month.gainPercent }}
      rows={
        <>
          <LedgerRow label="Month on month" kind="month">
            <ChangeFigures cents={month.monthlyGain} ratio={month.monthlyGainPercent} />
          </LedgerRow>
          <LedgerRow label="Year to date" kind="month">
            <ChangeFigures cents={month.yearToDateGain} ratio={month.yearToDatePercent} />
          </LedgerRow>
          <LedgerRow label="Year on year" kind="month">
            <ChangeFigures cents={month.yearOverYearGain} ratio={month.yearOverYearPercent} />
          </LedgerRow>
        </>
      }
    >
      {note !== null && (
        <Stratum step={4} holds="row">
          <CardDialog summary="Compared with which statements">
            <p>{note}</p>
          </CardDialog>
        </Stratum>
      )}
      {fix !== undefined && (
        <Stratum step={4} holds="row">
          <OpenRow
            class="statement-fix-open"
            disabled={fix.saving || fix.locked}
            onClick={() => {
              fix.pick(month.date, null);
            }}
          >
            <span>Fix this statement</span>
          </OpenRow>
          <FixResult fix={fix} putBack>
            This statement is corrected.
          </FixResult>
        </Stratum>
      )}
    </ValueCard>
  );
}
