import type { JSX } from "preact";
import { useState } from "preact/hooks";
import type { LedgerState } from "../../../../../core/portfolio/ledger";
import { amendStatement, type StatementCorrection } from "../../../../../core/statements/statement-change";
import { formatDateLong, type IsoDate } from "../../../../../core/values/iso-date";
import { MAX_COMMENT_LENGTH } from "../../../../../core/portfolio/ledger";
import { AmountField, isUnusableAmount } from "../../../presentation/amount-field";
import { fundInvested } from "../../../presentation/cards/fund-invested";
import { Signed } from "../../../presentation/figures/signed-figures";
import { Amount, usePrivacy } from "../../../presentation/privacy/privacy";
import { RevealGate } from "../../../presentation/privacy/reveal-gate";
import { Button } from "../../../shared/controls/actions/button";
import { Card } from "../../../shared/controls/cards/card";
import { Stratum } from "../../../shared/controls/cards/stratum";
import { Field } from "../../../shared/controls/field";
import { Notice } from "../../../shared/controls/notice";
import { PendingButton } from "../../../shared/controls/pending-button";
import { RangeSelector } from "../../../shared/ui/range-selector";
import { ShowWhen } from "../../../shared/ui/show-when";
import type { OverviewFund } from "../model/overview-model";
import type { Corrections } from "./corrections";
import { answeredMoney, answeredValue, type FixAnswer, needsWords, savedAnswer, type Way } from "./fix-answer";

const WAYS = [
  { id: "none", label: "No" },
  { id: "in", label: "Put in" },
  { id: "out", label: "Took out" },
] as const;

const wrong = (text: string): string | undefined =>
  text.trim() !== "" && isUnusableAmount(text) ? "Enter an amount like 1250,00" : undefined;

/** Keeps the amount typed for the other direction, so a wrong choice of direction costs one press. */
function turned(answer: FixAnswer, way: Way): FixAnswer {
  return {
    ...answer,
    way,
    added: way === "in" && answer.added === "" ? answer.received : answer.added,
    received: way === "out" && answer.received === "" ? answer.added : answer.received,
  };
}

/**
 * One statement's figures for one fund, to be corrected: what it is about, its value and the money, what that changes, then
 * save. Mounted for one date at a time, so it always starts from what is saved.
 */
export function FixForm(props: {
  readonly corrections: Corrections;
  readonly fund: OverviewFund;
  readonly date: IsoDate;
  readonly saving: boolean;
  /** A save whose outcome is unknown is only checked, never sent again. */
  readonly locked: boolean;
  /** What became of the last save, where it did not simply succeed. */
  readonly outcome: JSX.Element;
  readonly onSave: (correction: StatementCorrection) => void;
  readonly onCancel: () => void;
}): JSX.Element | null {
  const { corrections, fund, date, saving } = props;
  const { ledger } = corrections;
  const hidden = usePrivacy();
  const index = ledger.snapshots.findIndex((snapshot) => snapshot.date === date);
  const holding = ledger.snapshots[index]?.holdings[fund.isin];
  const [answer, setAnswer] = useState<FixAnswer | null>(() => (holding === undefined ? null : savedAnswer(holding)));
  if (holding === undefined || answer === null) return null;

  const previous =
    ledger.snapshots[index - 1]?.holdings[fund.isin] === undefined ? undefined : ledger.snapshots[index - 1];
  const money = answeredMoney(answer);
  const value = answeredValue(holding, answer);
  const comment = answer.comment.trim();
  // The first statement holds opening balances, so only its value can be fixed.
  const opening = index === 0;
  const figuresChanged =
    money !== null &&
    value !== null &&
    (value !== holding.value || money.moneyIn !== holding.moneyIn || money.moneyOut !== holding.moneyOut);
  const changed = money !== null && value !== null && (figuresChanged || comment !== holding.comment);
  const asksWords = needsWords(holding, answer);
  const correction = changed && !(asksWords && comment === "") ? { isin: fund.isin, value, ...money, comment } : null;
  const result = correction === null ? null : amendStatement(ledger, date, correction, "preview");
  const after = result?.ok === true && figuresChanged ? figuresOf(corrections, result.state, fund.isin) : null;
  const shown = after ?? fund;
  const closed = shown.status === "closed";
  const invested = fundInvested(closed, shown.latest);

  return (
    <form
      class="statement-fix"
      onSubmit={(event) => {
        event.preventDefault();
        if (!hidden && !props.locked && correction !== null && result?.ok === true) props.onSave(correction);
      }}
    >
      <p class="statement-fix-context">
        <strong>{fund.name}</strong>
        {previous !== undefined && (
          <span>
            {formatDateLong(previous.date)} to {formatDateLong(date)}
          </span>
        )}
      </p>
      <div class="statement-fix-column">
        {holding.status !== "closed" && (
          <AmountField
            id="fix-value"
            label="Value on this statement"
            currency="sign"
            value={answer.value}
            disabled={saving}
            onInput={(typed) => {
              setAnswer({ ...answer, value: typed });
            }}
            error={wrong(answer.value)}
          />
        )}
        {opening && <p class="statement-fix-context">This is your first statement, so only its value can be fixed.</p>}
        {!opening && (
          <fieldset class="statement-fix-question">
            <legend>Did you put money in or take it out?</legend>
            <RangeSelector
              label="Did you put money in or take it out?"
              value={answer.way === "both" ? "" : answer.way}
              onChange={(way) => {
                setAnswer(turned(answer, way));
              }}
              options={WAYS}
            />
            <ShowWhen value={answer.way === "in" || answer.way === "both"}>
              {() => (
                <AmountField
                  id="fix-added"
                  label="Amount you put in"
                  currency="sign"
                  value={answer.added}
                  disabled={saving}
                  onInput={(added) => {
                    setAnswer({ ...answer, added });
                  }}
                  error={wrong(answer.added)}
                />
              )}
            </ShowWhen>
            <ShowWhen value={answer.way === "out" || answer.way === "both"}>
              {() => (
                <AmountField
                  id="fix-received"
                  label="Amount you took out"
                  currency="sign"
                  value={answer.received}
                  disabled={saving}
                  onInput={(received) => {
                    setAnswer({ ...answer, received });
                  }}
                  error={wrong(answer.received)}
                />
              )}
            </ShowWhen>
          </fieldset>
        )}
        <ShowWhen value={asksWords}>
          {() => (
            <Field label="What was this money?">
              {(control) => (
                <input
                  {...control}
                  type="text"
                  maxLength={MAX_COMMENT_LENGTH}
                  value={answer.comment}
                  disabled={saving}
                  onInput={(event) => {
                    setAnswer({ ...answer, comment: event.currentTarget.value });
                  }}
                />
              )}
            </Field>
          )}
        </ShowWhen>
      </div>
      <div class="statement-fix-column">
        <Card look="deep" class="statement-fix-outcome">
          <Stratum step={0} holds="text">
            <span class="statement-fix-label">{after === null ? "Gain today" : "Gain after saving"}</span>
            <strong class="statement-fix-figure">
              <Signed cents={shown.latest?.gain ?? null} />
            </strong>
            <ShowWhen value={was(after?.latest?.gain, fund.latest?.gain)}>
              {(before) => (
                <span class="statement-fix-was">
                  was <Signed cents={before} />
                </span>
              )}
            </ShowWhen>
          </Stratum>
          <Stratum step={2} holds="text">
            <span class="statement-fix-line">
              <span>{invested.label}</span>
              <strong>{invested.cents === null ? null : <Amount cents={invested.cents} />}</strong>
            </span>
            <ShowWhen
              value={
                after === null
                  ? undefined
                  : was(invested.cents, fundInvested(fund.status === "closed", fund.latest).cents)
              }
            >
              {(before) => (
                <span class="statement-fix-was">
                  was <Amount cents={before} />
                </span>
              )}
            </ShowWhen>
          </Stratum>
        </Card>
        <ShowWhen value={result !== null && !result.ok ? result.message : null}>
          {(message) => (
            <Notice tone="error" role="alert" title="This change does not fit your history">
              <p>{message}</p>
            </Notice>
          )}
        </ShowWhen>
        {props.outcome}
      </div>
      <div class="statement-fix-actions">
        <RevealGate level="primary">
          {(gate) => (
            <PendingButton
              {...gate}
              type="submit"
              level="primary"
              busy={saving}
              label="Save"
              busyLabel="Saving…"
              disabled={props.locked || result?.ok !== true}
            />
          )}
        </RevealGate>
        <Button disabled={saving} onClick={props.onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

/** The saved figure, shown as "was" only where the change moves it. */
function was<Cents>(next: Cents | null | undefined, saved: Cents | null | undefined): Cents | undefined {
  return next === undefined || saved === null || saved === next ? undefined : saved;
}

function figuresOf(corrections: Corrections, ledger: LedgerState, isin: string): OverviewFund | null {
  return corrections.overviewOf(ledger).funds.find((fund) => fund.isin === isin) ?? null;
}
