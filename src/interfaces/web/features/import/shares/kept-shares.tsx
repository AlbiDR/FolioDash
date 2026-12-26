import type { JSX } from "preact";
import type { PlanRow } from "../../../../../core/statements/import-plan";
import { countOf } from "../../../presentation/count-text";
import { MASK } from "../../../presentation/privacy/privacy-choice";
import { usePrivacy } from "../../../presentation/privacy/privacy";
import { Disclosure } from "../../../shared/controls/disclosure";
import type { SharePosition, SharePositions } from "./share-answers";

/** The share counts and costs a statement keeps from the last one, so nothing left empty is saved unseen. */
export function KeptShares(props: { readonly rows: readonly PlanRow[]; readonly kept: SharePositions }): JSX.Element {
  const hidden = usePrivacy();
  const shown = (figure: string): string => (hidden ? MASK : figure);
  const words = ({ shares, cost }: SharePosition): string =>
    [
      shares === null ? null : `${shown(shares)} shares`,
      cost === null ? null : `${shares === null ? "cost" : "at"} ${shown(cost)}€`,
    ]
      .filter((part) => part !== null)
      .join(" ");
  const funds = props.rows.flatMap((row) => {
    const kept = props.kept[row.isin];
    return kept === undefined ? [] : [{ row, kept }];
  });
  return (
    <Disclosure
      summary="Same shares as last time"
      description={`${countOf(funds.length, "fund keeps", "funds keep")} the figures of the last statement.`}
    >
      <dl class="facts stacked">
        {funds.map(({ row, kept }) => (
          <div key={row.isin}>
            <dt>{row.name}</dt>
            <dd>{words(kept)}</dd>
          </div>
        ))}
      </dl>
    </Disclosure>
  );
}
