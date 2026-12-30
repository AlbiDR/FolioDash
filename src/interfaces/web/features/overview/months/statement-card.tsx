import type { JSX } from "preact";
import { LengthStages } from "../../../shared/ui/words/length-stages";
import type { StatementLabel } from "../../../../../core/statements/statement-labels";
import type { EuroCents } from "../../../../../core/values/money";
import { CardDialog } from "../../../shared/controls/dialog/card-dialog";
import { ChangeFigures, LedgerRow } from "../../../presentation/cards/value-ledger";
import {
  MONTH_GAIN,
  PERIOD_GAINS,
  TOTAL_GAIN,
  YEAR_GAIN,
  YEAR_TO_DATE_GAIN,
} from "../../../presentation/figures/gain-names";
import { Stratum } from "../../../shared/controls/cards/stratum";
import { ValueCard } from "../cards/value-card";
import type { OverviewMonth } from "../model/overview-model";
import { comparisonHints, comparisonNote, statementStages } from "./months-parts";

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
  return (
    <ValueCard
      headingId="statement-heading"
      title="Statement"
      context={[
        <time dateTime={month.date}>
          <LengthStages words={statementStages(month.date, props.label)} />
        </time>,
      ]}
      class="month-summary"
      lead={<span class="month-confirm-cue" key={month.date} aria-hidden="true" />}
      value={month.value}
      invested={{ label: "Net invested", cents: props.invested }}
      gain={{ label: TOTAL_GAIN, cents: month.gain, ratio: month.gainPercent }}
      rows={
        <>
          <LedgerRow label={MONTH_GAIN} beside={PERIOD_GAINS} kind="month">
            <ChangeFigures cents={month.monthlyGain} ratio={month.monthlyGainPercent} />
          </LedgerRow>
          <LedgerRow label={YEAR_TO_DATE_GAIN} beside={PERIOD_GAINS} kind="month">
            <ChangeFigures cents={month.yearToDateGain} ratio={month.yearToDatePercent} />
          </LedgerRow>
          <LedgerRow label={YEAR_GAIN} beside={PERIOD_GAINS} kind="month">
            <ChangeFigures cents={month.yearOverYearGain} ratio={month.yearOverYearPercent} />
          </LedgerRow>
        </>
      }
    >
      <Stratum step={4} holds="row">
        <CardDialog
          summary="Compared with which statements"
          title={<LengthStages words={["Compared with which statements", "Compared with"]} />}
        >
          <p>{comparisonNote(month)}</p>
          {comparisonHints(month).map((hint) => (
            <p key={hint}>{hint}</p>
          ))}
        </CardDialog>
      </Stratum>
    </ValueCard>
  );
}
