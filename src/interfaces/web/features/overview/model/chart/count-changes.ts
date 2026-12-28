import type { CountChange } from "../../../../../../core/portfolio/share-price";
import { formatDateLong, type IsoDate } from "../../../../../../core/values/iso-date";
import type { ObservationName } from "../../../../presentation/charts/inspection/observation-name";
import { italianDecimal } from "../../../../presentation/figures/italian-decimal";

/**
 * The points before which the value per share stops and starts again, because the shares are counted anew and no money
 * says why (core `unpaidCountChanges`). A point of a week or a month takes every change since the point before it.
 */
export function countBreaks(
  changes: readonly (CountChange | null)[],
  from: number,
  indexes: readonly number[],
): ReadonlySet<number> {
  let begin = from;
  return new Set(
    indexes.filter((close) => {
      const changed = changes.slice(begin, close + 1).some((change) => change !== null);
      begin = close + 1;
      return changed;
    }),
  );
}

/** Says on the point itself why the line starts again there. */
export const countChangeName = (name: ObservationName): ObservationName => ({
  ...name,
  kind: "Shares changed, no money",
});

/** Says under the chart's title when it starts again and why. The counts are the person's own, so they go when amounts are hidden. */
export function countChangeNote(
  dates: readonly IsoDate[],
  changes: readonly (CountChange | null)[],
  from: number,
  hidden: boolean,
): string | undefined {
  const found = changes.flatMap((change, index) => {
    const date = dates[index];
    if (change === null || date === undefined || index < from) return [];
    const counts = hidden ? "" : ` (${italianDecimal(change.from)} → ${italianDecimal(change.to)})`;
    return [`${formatDateLong(date)}${counts}`];
  });
  return found.length === 0
    ? undefined
    : `Your shares changed with no money moved on ${found.join(", ")}, so the line starts again there.`;
}
