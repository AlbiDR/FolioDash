import type { JSX } from "preact";
import type { Holding } from "../../../../../core/portfolio/ledger";
import { type IsoDate, formatDateLong, formatDayMonth } from "../../../../../core/values/iso-date";
import type { EuroCents } from "../../../../../core/values/money";
import { Amount } from "../../../presentation/privacy/privacy";
import { Button } from "../../../shared/controls/actions/button";
import { Icon } from "../../../shared/ui/icons";
import type { HistoryRow } from "../model/history/history-row";

export interface ListedStatement extends HistoryRow {
  /** Net invested differs from the statement before it. */
  readonly moved: boolean;
  /** What the person recorded, where this statement's money can be corrected. */
  readonly holding?: Holding | undefined;
}

/**
 * Part of one year's statements. Its rows are read; while a statement is being picked, the ones that can be corrected
 * stand up and can be pressed. Both states are one drawing, so every part of the change is a transition.
 */
export function StatementList(props: {
  readonly rows: readonly ListedStatement[];
  readonly label: string;
  readonly continued: boolean;
  readonly picking: boolean;
  /** The first statement a correction changed, whose figures are marked once. */
  readonly changedFrom: IsoDate | null;
  readonly onPick: (date: IsoDate, row: HTMLElement) => void;
}): JSX.Element {
  return (
    <div class="statement-list">
      <table
        class={props.continued ? "data-table history-list history-continued" : "data-table history-list"}
        data-picking={props.picking ? "" : undefined}
        aria-label={props.label}
      >
        <thead>
          <tr>
            <th scope="col">Statement</th>
            <th scope="col">Value</th>
            <th scope="col">Net invested</th>
          </tr>
        </thead>
        <tbody>
          {props.rows.map((row) => (
            <Row key={row.date} row={row} {...props} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Row(props: {
  readonly row: ListedStatement;
  readonly picking: boolean;
  readonly changedFrom: IsoDate | null;
  readonly onPick: (date: IsoDate, row: HTMLElement) => void;
}): JSX.Element {
  const { row, picking } = props;
  const { holding } = row;
  return (
    <tr data-changed={props.changedFrom !== null && row.date >= props.changedFrom ? "" : undefined}>
      <th scope="row">
        <span class="history-date">
          <span class="history-pencil" data-shown={picking && holding !== undefined ? "" : undefined}>
            <Icon name="pencil" size={16} />
          </span>
          <time dateTime={row.date}>
            {formatDayMonth(row.date)}
            <span class="visually-hidden"> {row.date.slice(0, 4)}</span>
          </time>
        </span>
        {picking && holding !== undefined && (
          <Button
            level="bare"
            class="history-pick"
            aria-haspopup="dialog"
            aria-label={`Fix ${formatDateLong(row.date)}`}
            onClick={(event) => {
              props.onPick(row.date, event.currentTarget);
            }}
          >
            {null}
          </Button>
        )}
      </th>
      <td>
        <Amount cents={row.value} />
      </td>
      <td class={row.moved ? "history-moved" : "history-same"}>
        <Amount cents={row.netInvested} />
        {holding !== undefined && holding.moneyIn !== 0 && (
          <Note words="You put in" cents={holding.moneyIn} shown={picking} />
        )}
        {holding !== undefined && holding.moneyOut !== 0 && (
          <Note words="You took out" cents={holding.moneyOut} shown={picking} />
        )}
      </td>
    </tr>
  );
}

/** Why net invested moved, under the figure it moved: shown while a statement is being picked. */
function Note(props: { readonly words: string; readonly cents: EuroCents; readonly shown: boolean }): JSX.Element {
  return (
    <span class="history-note" aria-hidden={!props.shown}>
      <span>
        {props.words} <Amount cents={props.cents} />
      </span>
    </span>
  );
}
