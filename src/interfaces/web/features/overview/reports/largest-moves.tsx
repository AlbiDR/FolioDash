import type { JSX } from "preact";
import { SignedPair } from "../../../presentation/figures/signed-figures";
import { LengthStages, type StagedWords } from "../../../shared/ui/words/length-stages";
import { type FundMove, largestMoves } from "../model/reports/largest-moves";
import type { MonthOrder } from "../model/reports/month-funds";
import type { OverviewFund, OverviewMonth } from "../model/overview-model";

/** What a fund is the largest by: its amount, its percentage, or both at once. */
type Reading = "amount" | "percentage" | "both";

const WORDS: Readonly<Record<Reading, (fund: string) => StagedWords>> = {
  // shared-allow money-in-stages: the sign names the unit, and the amount itself is drawn whole beside the words
  amount: (fund) => [`Largest amount: ${fund}`, `Largest €: ${fund}`, `€: ${fund}`],
  percentage: (fund) => [`Largest percentage: ${fund}`, `Largest %: ${fund}`, `%: ${fund}`],
  // shared-allow money-in-stages: the sign names the unit, and both figures are drawn whole beside the words
  both: (fund) => [`Largest: ${fund}`, `Largest: ${fund}`, `€%: ${fund}`],
};

/** How many lines `LargestMoves` takes for a month. */
export function moveLines(month: OverviewMonth): number {
  const { amount, percentage } = largestMoves(month);
  if (amount === null) return 0;
  return percentage === null || amount.isin === percentage.isin ? 1 : 2;
}

/**
 * The fund that moved the portfolio most in a month and the one that moved most itself, each with its amount and its
 * percentage; one line where one fund leads by both. The reading a list is ordered by comes forward.
 */
export function LargestMoves(props: {
  readonly month: OverviewMonth;
  readonly funds: readonly OverviewFund[];
  readonly order?: MonthOrder;
}): JSX.Element | null {
  const { amount, percentage } = largestMoves(props.month);
  if (amount === null) return null;
  const line = (of: FundMove, by: Reading): JSX.Element => (
    <span
      class="largest-move"
      data-ordered={props.order === by || (by === "both" && Boolean(props.order)) ? "" : undefined}
    >
      <LengthStages
        words={WORDS[by](props.funds.find((fund) => fund.isin === of.isin)?.name ?? of.isin)}
        beside={props.funds.flatMap(({ name }) => [WORDS.amount(name), WORDS.percentage(name)])}
      />
      <SignedPair class="quiet-pair" cents={of.cents} ratio={of.ratio} missingRatio="hide" />
    </span>
  );
  return (
    <span class="largest-moves">
      {amount.isin === percentage?.isin ? (
        line(amount, "both")
      ) : (
        <>
          {line(amount, "amount")}
          {percentage !== null && line(percentage, "percentage")}
        </>
      )}
    </span>
  );
}
