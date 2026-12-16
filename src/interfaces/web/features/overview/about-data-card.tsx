import type { JSX } from "preact";
import { CardDisclosure } from "../../shared/controls/card-disclosure";
import { formatDateBrief, type IsoDate } from "../../../../core/values/iso-date";
import type { OverviewKpi } from "./model/overview-model";
import { RowLink } from "../../shared/controls/row-link";

/** The meaning of every figure, in plain words. The exact definitions stay one click further down. */
const GLOSSARY: readonly { readonly term: string; readonly meaning: string }[] = [
  {
    term: "Portfolio value",
    meaning: "What your funds are worth on the latest bank statement. Cash in the account is not included.",
  },
  {
    term: "Net invested",
    meaning: "Money you paid in, minus money you took out.",
  },
  {
    term: "Gain",
    meaning: "Portfolio value minus net invested. It includes profit already made on funds you sold.",
  },
  {
    term: "Past month",
    meaning: "Change in gain between actual statements around one calendar month apart.",
  },
  {
    term: "Year to date",
    meaning: "How much the gain changed since last December's close.",
  },
  {
    term: "Year on year",
    meaning: "How much the gain changed since the same month's close last year.",
  },
  {
    term: "Percentages",
    meaning:
      "Gain is divided by net invested. Period percentages are returns adjusted for money you added or took out, estimated from your statements. None is a yearly rate.",
  },
];

/**
 * Month-on-month change by calendar year and month, as the sheet's matrix gives it, with each cell tinted by the size
 * of the move. The signed figure is always written in the cell, so the tint is only a quick read of where the big
 * months were. It appears once the history spans two calendar years, where a row of months is no longer the bars above.
 */
const plural = (count: number, one: string, many: string): string => `${String(count)} ${count === 1 ? one : many}`;

/**
 * The decided About this data card (portfolio-mobile-redesign.md), the last card on the page as reference material: a
 * context line, then three rows. Month by month and Checkpoints open their views with a right chevron; What the
 * numbers mean, last, opens in place with a down chevron and holds the plain meanings and the exact definitions.
 */
export function AboutDataCard(props: {
  readonly dates: readonly IsoDate[];
  /** How many months those statements close, which is what Month by month lists. */
  readonly monthCount: number;
  readonly fundCount: number;
  readonly kpis: readonly OverviewKpi[];
}): JSX.Element {
  const first = props.dates[0];
  return (
    <div class="card cell-12 about-data">
      <h3 class="card-title">About this data</h3>
      <p class="about-context">
        {plural(props.dates.length, "statement", "statements")}
        {props.monthCount === 0 ? "" : ` over ${plural(props.monthCount, "month", "months")}`}
        {first === undefined ? "" : ` since ${formatDateBrief(first)}`}
        {" · "}
        {plural(props.fundCount, "fund", "funds")} ever held
      </p>
      <RowLink href="#months">Month by month</RowLink>
      <RowLink href="#checkpoints">Checkpoints</RowLink>
      <CardDisclosure class="about-numbers dashboard-glossary" summary="What the numbers mean">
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
          Monthly reporting uses month closes: a month’s close is its last statement, and an early export counts as the
          month it closes. Past month uses actual statement dates. A dash means the figure cannot be calculated.
        </p>
      </CardDisclosure>
    </div>
  );
}
