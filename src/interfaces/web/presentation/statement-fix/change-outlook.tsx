import type { JSX } from "preact";
import type { LedgerState } from "../../../../core/portfolio/ledger";
import { computeMetrics } from "../../../../core/portfolio/metrics";
import type { StatementChangeResult } from "../../../../core/statements/statement-change";
import { formatDateLong } from "../../../../core/values/iso-date";
import { Amount } from "../privacy/privacy";
import { LiveStatus } from "../../shared/controls/live-status";

/**
 * What a change further back does to net invested at the latest statement, said before anything is saved.
 *
 * @catalogue Messages and status
 * @instead a screen's own words on what a change to an older statement does
 */
export function ChangeOutlook(props: {
  readonly current: LedgerState;
  readonly changed: StatementChangeResult;
}): JSX.Element {
  const { current, changed } = props;
  if (!changed.ok)
    return (
      <LiveStatus class="field-error" urgent>
        {changed.message}
      </LiveStatus>
    );
  const before = computeMetrics(current).at(-1);
  const after = computeMetrics(changed.state).at(-1);
  if (before === undefined || after === undefined) return <p class="hint">Your portfolio will be empty.</p>;
  return (
    <p class="hint change-outlook">
      {before.invested === after.invested ? (
        <>
          Net invested on {formatDateLong(after.date)} stays <Amount cents={after.invested} />.
        </>
      ) : (
        <>
          Net invested on {formatDateLong(after.date)} changes from <Amount cents={before.invested} /> to{" "}
          <Amount cents={after.invested} />.
        </>
      )}
    </p>
  );
}
