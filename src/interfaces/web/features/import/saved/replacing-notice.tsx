import type { JSX } from "preact";
import type { LedgerState } from "../../../../../core/portfolio/ledger";
import { type IsoDate, formatDateLong } from "../../../../../core/values/iso-date";
import { Amount } from "../../../presentation/privacy/privacy";
import { Notice } from "../../../shared/controls/notice";
import { Button } from "../../../shared/controls/actions/button";
import { Disclosure } from "../../../shared/controls/disclosure";
import { ShowWhen } from "../../../shared/ui/show-when";

/** Says which statement the one being added will replace, with the saved values beside it to compare against. */
export function ReplacingNotice(props: {
  readonly ledger: LedgerState;
  readonly of: IsoDate;
  readonly disabled: boolean;
  /** The new file is already chosen, so the saved values are kept out of the way of what was read from it. */
  readonly chosen: boolean;
  readonly onCancel: () => void;
}): JSX.Element | null {
  const saved = props.ledger.snapshots.find((snapshot) => snapshot.date === props.of);
  if (saved === undefined) return null;
  const later = saved !== props.ledger.snapshots.at(-1);
  const values = (
    <dl class="facts stacked">
      {props.ledger.funds.map((fund) => {
        const holding = saved.holdings[fund.isin];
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
  );
  return (
    <Notice
      tone="warning"
      class="import-replacing"
      title={`Replacing the statement of ${formatDateLong(saved.date)}`}
      level={3}
      action={
        <Button disabled={props.disabled} onClick={props.onCancel}>
          Keep it as it is
        </Button>
      }
    >
      <p>
        {props.chosen ? "Check the new one below." : "Add the right one below."} Nothing changes until you save it.
        {later && " The statements after it are recalculated."}
        {!props.chosen && " Saved now:"}
      </p>
      <ShowWhen value={!props.chosen}>{values}</ShowWhen>
      <ShowWhen value={props.chosen}>
        <Disclosure summary="What is saved now">{values}</Disclosure>
      </ShowWhen>
    </Notice>
  );
}
