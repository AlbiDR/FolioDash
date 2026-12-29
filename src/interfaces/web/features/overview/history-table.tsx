import type { JSX } from "preact";
import { usePanelRows } from "../../shared/controls/dialog/panel-rows";
import { Amount } from "../../presentation/privacy/privacy";
import { StagedDate } from "../../presentation/figures/staged-date";
import type { HistoryRow } from "./model/history/history-row";

/** One fund's statements as a scrollable table: date, value and net invested, in the order given. */
export function HistoryTable(props: { readonly rows: readonly HistoryRow[]; readonly label: string }): JSX.Element {
  const rows = usePanelRows(props.rows);
  return (
    <div class="table-scroll flat" role="region" aria-label={props.label} tabIndex={0}>
      <table class="data-table statement-table">
        <thead>
          <tr>
            <th scope="col">Statement</th>
            <th scope="col">Value</th>
            <th scope="col">Net invested</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.date}>
              <th scope="row">
                <StagedDate date={row.date} />
              </th>
              <td>
                <Amount cents={row.value} />
              </td>
              <td>
                <Amount cents={row.netInvested} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
