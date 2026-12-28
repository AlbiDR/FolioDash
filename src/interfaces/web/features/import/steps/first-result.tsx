import type { ComponentChildren, JSX } from "preact";
import type { LedgerState } from "../../../../../core/portfolio/ledger";
import { statementAmounts } from "../../../../../core/portfolio/metrics";
import { type IsoDate, formatDateLong } from "../../../../../core/values/iso-date";
import type { EuroCents } from "../../../../../core/values/money";
import { Amount } from "../../../presentation/privacy/privacy";
import { Signed } from "../../../presentation/figures/signed-figures";
import "../styles/manual.css";

export function FundTable(props: {
  readonly label: string;
  readonly heads: readonly [string, string];
  readonly rows: readonly {
    readonly isin: string;
    readonly name: string;
    readonly note?: ComponentChildren;
    readonly cells: readonly [EuroCents, EuroCents];
  }[];
}): JSX.Element {
  return (
    <table class="data-table" aria-label={props.label}>
      <thead>
        <tr>
          <th scope="col">Fund</th>
          <th scope="col">{props.heads[0]}</th>
          <th scope="col">{props.heads[1]}</th>
        </tr>
      </thead>
      <tbody>
        {props.rows.map((row) => (
          <tr key={row.isin}>
            <th scope="row">
              {row.name}
              {row.note}
            </th>
            <td>
              <Amount cents={row.cells[0]} />
            </td>
            <td>
              <Amount cents={row.cells[1]} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function Fact(props: { readonly label: string; readonly children: ComponentChildren }): JSX.Element {
  return (
    <div>
      <dt>{props.label}</dt>
      <dd>{props.children}</dd>
    </div>
  );
}

/** The value of the portfolio on the statement's day, under what it is made of. */
export function WorthNow(props: { readonly date: IsoDate; readonly cents: EuroCents }): JSX.Element {
  return (
    <p class="manual-now">
      <span>On {formatDateLong(props.date)}</span>
      <strong>
        <Amount cents={props.cents} />
      </strong>
    </p>
  );
}

/** What a first statement comes to, the same from a bank file as typed by hand: the money put in, the gain and the value. */
export function FirstResult(props: { readonly state: LedgerState }): JSX.Element | null {
  const { state } = props;
  const now = state.snapshots.at(-1);
  if (now === undefined) return null;
  const { invested, gain } = statementAmounts(now);
  return (
    <div class="manual-result">
      <div>
        <dl class="facts stacked">
          <Fact label="You have put in">
            <Amount cents={invested} />
          </Fact>
          <Fact label="Your gain so far">
            <Signed cents={gain} />
          </Fact>
        </dl>
        <WorthNow date={now.date} cents={now.fundsSubtotal} />
      </div>
      <FundTable
        label="Each fund"
        heads={["Put in", "Worth"]}
        rows={state.funds.flatMap((fund) => {
          const holding = now.holdings[fund.isin];
          return holding === undefined
            ? []
            : [{ isin: fund.isin, name: fund.name, cells: [holding.netInvested, holding.value] as const }];
        })}
      />
    </div>
  );
}
