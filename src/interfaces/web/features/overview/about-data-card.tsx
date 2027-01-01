import type { JSX } from "preact";
import { CardDialog } from "../../shared/controls/dialog/card-dialog";
import { formatDateLong, type IsoDate } from "../../../../core/values/iso-date";
import type { OverviewKpi } from "./model/overview-model";
import { MONTH_GAIN, TOTAL_GAIN, YEAR_GAIN, YEAR_TO_DATE_GAIN } from "../../presentation/figures/gain-names";
import { fullWords } from "../../shared/ui/words/length-stages";
import { RowLink } from "../../shared/controls/row-link";
import { countOf } from "../../presentation/count-text";
import { Card } from "../../shared/controls/cards/card";

/** The meaning of every figure, in plain words. The exact definitions stay one click further down. */
const GLOSSARY: readonly { readonly term: string; readonly meaning: string }[] = [
  {
    term: "Portfolio value",
    meaning:
      "What your funds are worth on the date shown: at the newest published prices, or on your latest bank statement. Cash in the account is not included.",
  },
  {
    term: "Net invested",
    meaning: "Money you paid in, minus money you took out.",
  },
  {
    term: fullWords(TOTAL_GAIN),
    meaning: "Portfolio value minus net invested. It includes profit already made on funds you sold.",
  },
  {
    term: fullWords(MONTH_GAIN),
    meaning: "How much the gain changed since the last day of the month before.",
  },
  {
    term: fullWords(YEAR_TO_DATE_GAIN),
    meaning: "How much the gain changed since 31 December.",
  },
  {
    term: fullWords(YEAR_GAIN),
    meaning: "How much the gain changed since the last day of the same month last year.",
  },
  {
    term: "Percentages",
    meaning:
      "Gain is divided by net invested, or by everything you paid in for a fund you have sold. Period percentages are time-weighted: money you add or take out counts at the statement that records it, so they show how your funds did, whatever your timing. None is a yearly rate.",
  },
];

/**
 * Month-on-month change by calendar year and month, as the sheet's matrix gives it, with each cell tinted by the size
 * of the move. The signed figure is always written in the cell, so the tint is only a quick read of where the big
 * months were. It appears once the history spans two calendar years, where a row of months is no longer the bars above.
 */

/**
 * The decided About this data card (portfolio-mobile-redesign.md), the last card on the page as reference material: a
 * context line, then four rows. Activity, Month by month and Checkpoints open their views with a right chevron; What the
 * numbers mean, last, opens in place with a down chevron and holds the plain meanings and the exact definitions.
 */
export function AboutDataCard(props: {
  readonly dates: readonly IsoDate[];
  /** How many months there are, which is what Month by month lists. */
  readonly monthCount: number;
  readonly fundCount: number;
  readonly kpis: readonly OverviewKpi[];
}): JSX.Element {
  const first = props.dates[0];
  return (
    <Card class="cell-12 about-data" title="About this data" level={3}>
      <p class="about-context">
        {countOf(props.dates.length, "statement")}
        {props.monthCount === 0 ? "" : ` over ${countOf(props.monthCount, "month")}`}
        {first === undefined ? "" : ` since ${formatDateLong(first)}`}
        {" · "}
        {countOf(props.fundCount, "fund")} ever held
      </p>
      <RowLink href="#activity">Activity</RowLink>
      <RowLink href="#months">Month by month</RowLink>
      <RowLink href="#checkpoints">Checkpoints</RowLink>
      <CardDialog class="about-numbers dashboard-glossary" summary="Definitions">
        <dl class="glossary">
          {GLOSSARY.map((entry) => (
            <div key={entry.term}>
              <dt>{entry.term}</dt>
              <dd>{entry.meaning}</dd>
            </div>
          ))}
        </dl>
        <h4 class="glossary-subheading">Exact definitions</h4>
        <dl class="glossary">
          {props.kpis.map((entry) => (
            <div key={entry.label}>
              <dt>{entry.label}</dt>
              <dd>{entry.note}</dd>
            </div>
          ))}
        </dl>
        <p class="hint">
          Every month is measured to its exact last day: by a statement of that day, otherwise by the published prices
          of that day, otherwise by an estimate between the values around it. A dash means the figure cannot be
          calculated.
        </p>
      </CardDialog>
    </Card>
  );
}
