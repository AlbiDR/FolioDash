import type { JSX } from "preact";
import type { LedgerState } from "../../../../../core/portfolio/ledger";
import { formatDateLong } from "../../../../../core/values/iso-date";
import { Amount } from "../../../presentation/privacy/privacy";
import { Notice } from "../../../shared/controls/notice";

/** Says which statement the one being added will replace, with the saved values beside it to compare against. */
export function ReplacingNotice(props: {
  readonly ledger: LedgerState;
  readonly disabled: boolean;
  readonly onCancel: () => void;
}): JSX.Element | null {
  const latest = props.ledger.snapshots.at(-1);
  if (latest === undefined) return null;
  return (
    <Notice
      tone="warning"
      class="import-replacing"
      title={`Replacing the statement of ${formatDateLong(latest.date)}`}
      level={3}
      action={
        <button type="button" disabled={props.disabled} onClick={props.onCancel}>
          Keep it as it is
        </button>
      }
    >
      <p>Add the right one below. Nothing changes until you save it. Saved now:</p>
      <dl class="saved-statements-list">
        {props.ledger.funds.map((fund) => {
          const holding = latest.holdings[fund.isin];
          return holding?.status === "active" ? (
            <div key={fund.isin}>
              <dt>{fund.name}</dt>
              <dd>
                <Amount cents={holding.value} />
              </dd>
            </div>
          ) : null;
        })}
      </dl>
    </Notice>
  );
}
