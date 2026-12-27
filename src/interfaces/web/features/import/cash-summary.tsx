import type { JSX } from "preact";
import type { FundCommand, PlanRow, applyImport } from "../../../../core/statements/import-plan";
import { type IsoDate, formatDateLong } from "../../../../core/values/iso-date";
import { FirstResult } from "./steps/first-result";
import { Amount } from "../../presentation/privacy/privacy";

const ACTION_TEXT: Readonly<Record<FundCommand["action"], string>> = {
  Start: "Starting balance",
  Add: "New fund",
  Keep: "Still held",
  Close: "Fully sold",
  Reopen: "Held again",
  Closed: "Remains closed",
};

export function CashSummary(props: {
  readonly result: Extract<ReturnType<typeof applyImport>, { readonly ok: true }>;
  readonly rows: readonly PlanRow[];
  readonly prefix: string;
  readonly date: IsoDate;
}): JSX.Element {
  const { result, rows, prefix } = props;
  if (result.state.snapshots.length === 1)
    return (
      <section aria-labelledby={`${prefix}-summary-heading`} class="summary">
        <h4 id={`${prefix}-summary-heading`}>What will be recorded for {formatDateLong(props.date)}</h4>
        <FirstResult state={result.state} />
      </section>
    );
  return (
    <section aria-labelledby={`${prefix}-summary-heading`} class="summary">
      <h4 id={`${prefix}-summary-heading`}>What will be recorded for {formatDateLong(props.date)}</h4>
      <ul class="fund-summary">
        {rows.map((row) => {
          const holding = result.state.snapshots[result.state.snapshots.length - 1]?.holdings[row.isin];
          return holding === undefined ? null : (
            <li key={row.isin}>
              <p class="fund-summary-name">
                {result.state.funds.find((fund) => fund.isin === row.isin)?.name ?? row.name}
              </p>
              <dl class="facts">
                <div>
                  <dt>After this update</dt>
                  <dd>{ACTION_TEXT[holding.action]}</dd>
                </div>
                <div>
                  <dt>Money added</dt>
                  <dd>
                    <Amount cents={holding.moneyIn} />
                  </dd>
                </div>
                <div>
                  <dt>Money received</dt>
                  <dd>
                    <Amount cents={holding.moneyOut} />
                  </dd>
                </div>
                <div>
                  <dt>Net invested</dt>
                  <dd>
                    <Amount cents={holding.netInvested} />
                  </dd>
                </div>
              </dl>
            </li>
          );
        })}
      </ul>
      <p class="hint summary-note">
        Check the money added and received for each fund, including both sides of any switch. Percentages that depend on
        when cash moved are estimates.
      </p>
    </section>
  );
}
