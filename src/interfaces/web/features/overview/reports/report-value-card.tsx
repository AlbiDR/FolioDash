import type { JSX } from "preact";
import { LengthStages } from "../../../shared/ui/words/length-stages";
import { CardDialog } from "../../../shared/controls/dialog/card-dialog";
import { ChangeFigures, LedgerRow } from "../../../presentation/cards/value-ledger";
import { TOTAL_GAIN, YEAR_GAIN, YEAR_TO_DATE_GAIN } from "../../../presentation/figures/gain-names";
import { Stratum } from "../../../shared/controls/cards/stratum";
import { ValueCard } from "../cards/value-card";
import type { OverviewMonth } from "../model/overview-model";
import { comparisonHints, comparisonNote, monthDayStages } from "./month-words";

/** The rows that stand under each other here, which change length together. */
const YEAR_GAINS = [YEAR_TO_DATE_GAIN, YEAR_GAIN];

/**
 * Where a month ended: the Portfolio value card's parts, title and ledger, on the month's last day, with what the value
 * stands on. Under the value and the total gain stand the changes that reach back further than the month; the month's own
 * change is in What changed beside it. Which days they were compared with is one closed row. Every figure comes from the
 * overview model; nothing here calculates.
 */
export function ReportValueCard(props: { readonly month: OverviewMonth }): JSX.Element {
  const { month } = props;
  return (
    <ValueCard
      headingId="month-heading"
      title="Portfolio value"
      context={[
        <time dateTime={month.date}>
          <LengthStages words={monthDayStages(month)} />
        </time>,
      ]}
      class="cell-4 month-summary"
      lead={<span class="month-confirm-cue" key={month.date} aria-hidden="true" />}
      value={month.value}
      invested={{ label: "Net invested", cents: month.invested }}
      gain={{ label: TOTAL_GAIN, cents: month.gain, ratio: month.gainPercent }}
      rows={
        <>
          <LedgerRow label={YEAR_TO_DATE_GAIN} beside={YEAR_GAINS} kind="month">
            <ChangeFigures cents={month.yearToDateGain} ratio={month.yearToDatePercent} />
          </LedgerRow>
          <LedgerRow label={YEAR_GAIN} beside={YEAR_GAINS} kind="month">
            <ChangeFigures cents={month.yearOverYearGain} ratio={month.yearOverYearPercent} />
          </LedgerRow>
        </>
      }
    >
      <Stratum step={4} holds="row">
        <CardDialog
          summary="Compared with which days"
          title={<LengthStages words={["Compared with which days", "Compared with"]} />}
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
