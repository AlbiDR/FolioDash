import type { JSX } from "preact";
import type { Snapshot } from "../../../../../core/portfolio/ledger";
import { formatDateLong } from "../../../../../core/values/iso-date";
import { countOf } from "../../../presentation/count-text";
import { FixPick } from "../../../presentation/statement-fix/fix-start";

/** A saved statement, only read until one is being picked: then the whole row is one button. */
export function StatementRow(props: {
  readonly snapshot: Snapshot;
  /** It has just left the list, and only its fading is still drawn. */
  readonly leaving: boolean;
  readonly picking: boolean;
  readonly onFix: (from: HTMLElement) => void;
}): JSX.Element {
  const { snapshot } = props;
  const date = formatDateLong(snapshot.date);
  return (
    <li class="fix-row" inert={props.leaving}>
      <span class="saved-statements-date">
        <span>{date}</span>
        <span class="saved-statements-funds">{countOf(Object.keys(snapshot.holdings).length, "fund")}</span>
      </span>
      {props.picking && <FixPick label={`Edit ${date}`} onPick={props.onFix} />}
    </li>
  );
}
