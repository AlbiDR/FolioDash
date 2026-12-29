import type { JSX } from "preact";
import { useState } from "preact/hooks";
import {
  EXPENSE_LABELS,
  EXPENSE_SHORT_LABELS,
  type ExpenseReport,
  expenseCategoryShares,
} from "../../../../core/expenses/work-expenses";
import { formatPercent } from "../../../../core/values/percent";
import { PinnedShareBar } from "../../presentation/charts/share/pinned-share-bar";
import { usePointing } from "../../shared/hooks/use-pointing";
import { LengthStages } from "../../shared/ui/words/length-stages";
import { COMMUTE_WORDS, ExpenseAmount, categoryToneClass, commuteWords } from "./expense-format";

/**
 * The year's costs by category: their total, the share bar, and a key that states each category's amount and share.
 * Pointing at a category in the key makes its piece of the bar stand out, as Holdings does for its funds. The bar and the
 * pointing are a picture of what the key already says, so neither is offered to assistive technology or the keyboard.
 */
export function ExpenseCategories(props: {
  readonly report: ExpenseReport;
  /** False while a conflicting day keeps the year from being added up: the amounts read as missing and no bar is drawn. */
  readonly ready: boolean;
  readonly hidden: boolean;
}): JSX.Element {
  const { report, ready, hidden } = props;
  const [pointed, setPointed] = useState<number | null>(null);
  const pointing = usePointing(setPointed);
  const shares = expenseCategoryShares(report.totalYearly, report.categoryTotals);
  // Hidden amounts show one plain piece, so there is no share to point out.
  const standing = hidden || pointed === null || (report.categoryTotals[pointed] ?? 0) <= 0 ? null : pointed;
  // A category without costs keeps an empty piece, so its share grows or goes with the others when the year changes.
  const pieces = EXPENSE_LABELS.map((label, index) => {
    const share = Math.max(0, report.categoryTotals[index] ?? 0);
    return {
      key: label,
      share,
      class: `${categoryToneClass(index)}${share === 0 ? " expense-share-none" : ""}`,
      active: standing === index,
    };
  });
  return (
    <div class="expense-categories" id="expense-breakdown" tabIndex={-1}>
      <div class="expense-categories-head">
        <h4 class="card-label">Categories</h4>
        <span class="expense-categories-total">
          <ExpenseAmount compact cents={ready ? report.totalYearly : null} />
        </span>
      </div>
      {ready && (hidden || pieces.some((piece) => piece.share > 0)) && (
        <PinnedShareBar
          class="expense-share"
          arrival="whole"
          pointing={standing !== null}
          segments={hidden ? [{ key: "hidden", share: 1, class: "expense-category-masked" }] : pieces}
        />
      )}
      <ul class="expense-category-legend">
        {EXPENSE_LABELS.map((label, index) => {
          const amount = report.categoryTotals[index] ?? null;
          const share = shares[index] ?? null;
          return (
            <li key={label} {...pointing(index)}>
              <span class="expense-category-name">
                <span class={`expense-category-dot ${categoryToneClass(index)}`} aria-hidden="true" />
                <span aria-hidden="true">
                  <LengthStages
                    words={commuteWords(index) ?? EXPENSE_SHORT_LABELS[index] ?? label}
                    beside={COMMUTE_WORDS}
                  />
                </span>
                <span class="visually-hidden">{label}</span>
              </span>
              <span class="expense-category-figure">
                <ExpenseAmount compact cents={ready ? amount : null} />
                {/* Hidden, the share is an empty line that keeps its place, so no row and nothing below the card moves. */}
                {ready && share !== null && (
                  <span class="expense-category-share">
                    {hidden ? "\u00a0" : formatPercent(share, { whole: true })}
                  </span>
                )}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
