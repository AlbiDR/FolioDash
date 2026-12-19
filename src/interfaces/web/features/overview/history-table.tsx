import type { JSX } from "preact";
import type { IsoDate } from "../../../../core/values/iso-date";
import type { EuroCents } from "../../../../core/values/money";
import { usePanelRows } from "../../shared/controls/dialog/panel-rows";
import { ChartDay } from "../../presentation/charts/inspection/chart-day";
import { Amount } from "../../presentation/privacy/privacy";

export interface HistoryRow {
  readonly date: IsoDate;
  readonly value: EuroCents | null;
  readonly netInvested: EuroCents | null;
}

/** One fund's statements as a scrollable table: date, value and net invested, in the order given. */
export function HistoryTable(props: {
  readonly rows: readonly HistoryRow[];
  readonly label: string;
  /** The month in each date: written out by default, or three letters. */
  readonly month?: "short" | "long";
  /** The second of two side-by-side halves of one list: its heading shows only while the halves sit side by side. */
  readonly continued?: boolean;
}): JSX.Element {
  const rows = usePanelRows(props.rows);
  return (
    <div class="table-scroll flat" role="region" aria-label={props.label} tabIndex={0}>
      <table
        class={
          props.continued === true
            ? "holdings-table statement-table statement-continued"
            : "holdings-table statement-table"
        }
      >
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
                <ChartDay day={row.date} month={props.month ?? "long"} />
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
