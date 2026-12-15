import type { JSX } from "preact";
import type { FundCommand, PlanRow, applyImport } from "../../../../core/statements/import-plan";
import type { RecordResult, RemoteSave } from "../../../../applications/import/import-model";
import { type IsoDate, formatDateLong } from "../../../../core/values/iso-date";
import { Amount } from "../../presentation/privacy/privacy";
import { CheckSaveButton } from "../../shared/controls/check-save-button";
import { Presence } from "../../shared/ui/presence";
import { Notice } from "../../shared/controls/notice";
import { saveText } from "../../presentation/save-text";

const ACTION_TEXT: Readonly<Record<FundCommand["action"], string>> = {
  Start: "Starting balance",
  Add: "New fund",
  Keep: "Still held",
  Close: "Fully sold",
  Reopen: "Held again",
  Closed: "Remains closed",
};

export type SaveState =
  | { readonly name: "idle" }
  | { readonly name: "saving"; readonly checking?: boolean }
  | { readonly name: "not-saved"; readonly message: string }
  | { readonly name: "refused"; readonly outcome: Extract<RecordResult, { status: "stale" | "rejected" | "damaged" }> }
  | { readonly name: "saved-not-reloaded" }
  | { readonly name: "unknown"; readonly message: string };

export function CashSummary(props: {
  readonly result: Extract<ReturnType<typeof applyImport>, { readonly ok: true }>;
  readonly rows: readonly PlanRow[];
  readonly prefix: string;
  readonly date: IsoDate;
}): JSX.Element {
  const { result, rows, prefix } = props;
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
      <p>
        Check the money added and received for each fund, including both sides of any switch. Percentages that depend on
        when cash moved are estimates.
      </p>
    </section>
  );
}

export function SaveOutcome(props: {
  readonly saving: SaveState;
  readonly save: RemoteSave | undefined;
  readonly checkSave: (save: RemoteSave) => Promise<void>;
}): JSX.Element {
  const { saving, save, checkSave } = props;
  return (
    <>
      <Presence show={saving.name === "not-saved"}>
        {saving.name === "not-saved" && (
          <Notice tone="error" level={4} title={saveText.statement.title[saving.name]}>
            <p>{saving.message}</p>
          </Notice>
        )}
      </Presence>
      <Presence show={saving.name === "refused"}>
        {saving.name === "refused" && (
          <Notice tone="error" level={4} title={saveText.statement.title[saving.outcome.status]}>
            {saving.outcome.status === "stale" && <p>{saveText.statement.text(saving.outcome)}</p>}
            {saving.outcome.status === "rejected" && (
              <>
                <p>{saveText.statement.text(saving.outcome)}</p>
                <ul>
                  {saving.outcome.messages.map((message) => (
                    <li key={message}>{message}</li>
                  ))}
                </ul>
              </>
            )}
            {saving.outcome.status === "damaged" && <p>{saveText.statement.text(saving.outcome)}</p>}
          </Notice>
        )}
      </Presence>
      <Presence show={saving.name === "saved-not-reloaded"}>
        {saving.name === "saved-not-reloaded" && (
          <Notice
            tone="error"
            level={4}
            title={saveText.statement.title[saving.name]}
            action={save !== undefined && <CheckSaveButton onCheck={() => void checkSave(save)} />}
          >
            <p>{saveText.statement.text({ status: saving.name })}</p>
          </Notice>
        )}
      </Presence>
      <Presence show={saving.name === "unknown" && save !== undefined}>
        {saving.name === "unknown" && save !== undefined && (
          <Notice
            tone="error"
            level={4}
            title={saveText.statement.title[saving.name]}
            action={<CheckSaveButton onCheck={() => void checkSave(save)} />}
          >
            <p>{saving.message}</p>
            <p>{saveText.statement.doNotRepeat}</p>
          </Notice>
        )}
      </Presence>
    </>
  );
}
