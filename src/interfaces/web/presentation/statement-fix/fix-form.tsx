import type { JSX } from "preact";
import { useState } from "preact/hooks";
import type { Holding, LedgerState, Snapshot } from "../../../../core/portfolio/ledger";
import { amendStatements, type StatementCorrection } from "../../../../core/statements/statement-change";
import { formatDateLong, type IsoDate, parseIsoDate } from "../../../../core/values/iso-date";
import { MAX_COMMENT_LENGTH } from "../../../../core/portfolio/ledger";
import { AmountField, isUnusableAmount } from "../amount-field";
import { DateField, isLateDate, todayOnDevice } from "../date-field";
import { fundInvested } from "../cards/fund-invested";
import { Signed } from "../figures/signed-figures";
import { Amount, usePrivacy } from "../privacy/privacy";
import { RevealGate } from "../privacy/reveal-gate";
import { Button } from "../../shared/controls/actions/button";
import { Card } from "../../shared/controls/cards/card";
import { Stratum } from "../../shared/controls/cards/stratum";
import { Field } from "../../shared/controls/field";
import { SelectField } from "../../shared/controls/select-field";
import { Notice } from "../../shared/controls/notice";
import { PendingButton } from "../../shared/controls/pending-button";
import { RangeSelector } from "../../shared/ui/range-selector";
import { ShowWhen } from "../../shared/ui/show-when";
import type { Corrections, FixFund } from "./corrections";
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

/** What one fund's answer amounts to: nothing changed, a correction to send, or something still to be put right. */
function drafted(isin: string, holding: Holding, answer: FixAnswer) {
  const money = answeredMoney(answer);
  const value = answeredValue(holding, answer);
  const comment = answer.comment.trim();
  if (money === null || value === null) return { state: "unready" } as const;
  const figures = value !== holding.value || money.moneyIn !== holding.moneyIn || money.moneyOut !== holding.moneyOut;
  if (!figures && comment === holding.comment) return { state: "same" } as const;
  if (needsWords(holding, answer) && comment === "") return { state: "unready" } as const;
  const correction: StatementCorrection = { isin, value, ...money, comment };
  return { state: "changed", correction, figures } as const;
}

/** Every fund of the statement, held ones first, each with what was typed for it. */
function draftsOf(snapshot: Snapshot, funds: readonly FixFund[], answers: Readonly<Record<string, FixAnswer>>) {
  return funds.flatMap((fund) => {
    const holding = snapshot.holdings[fund.isin];
    if (holding === undefined) return [];
    const answer = answers[fund.isin] ?? savedAnswer(holding);
    return [{ fund, holding, answer, ...drafted(fund.isin, holding, answer) }];
  });
}

const MARKS = { same: "", changed: " · changed", unready: " · unfinished" } as const;

/**
 * The figures of one saved statement, to be corrected: one fund at a time, each keeping what was typed for it, then one
 * save for all that changed. Mounted for one date at a time, so it always starts from what is saved.
 */
export function FixForm(props: {
  readonly corrections: Corrections;
  readonly date: IsoDate;
  /** The one fund to correct, on that fund's own page. Elsewhere every fund of the statement can be chosen. */
  readonly isin?: string | undefined;
  readonly saving: boolean;
  /** A save whose outcome is unknown is only checked, never sent again. */
  readonly locked: boolean;
  /** What became of the last save, where it did not simply succeed. */
  readonly outcome: JSX.Element;
  readonly onSave: (corrections: readonly StatementCorrection[], date: IsoDate) => void;
  readonly onCancel: () => void;
}): JSX.Element | null {
  const { corrections, date, saving } = props;
  const { ledger } = corrections;
  const hidden = usePrivacy();
  const [answers, setAnswers] = useState<Readonly<Record<string, FixAnswer>>>({});
  const [chosen, setChosen] = useState(props.isin);
  const [typed, setTyped] = useState<string>(date);
  const index = ledger.snapshots.findIndex((snapshot) => snapshot.date === date);
  const snapshot = ledger.snapshots[index];
  if (snapshot === undefined) return null;
  const saved = corrections.overviewOf(ledger).funds;
  const drafts = draftsOf(snapshot, saved, answers);
  const draft =
    drafts.find((each) => each.fund.isin === chosen) ??
    drafts.find((each) => each.holding.status !== "closed") ??
    drafts[0];
  if (draft === undefined) return null;
  const { fund, holding, answer } = draft;
  const setAnswer = (next: FixAnswer): void => {
    setAnswers({ ...answers, [fund.isin]: next });
  };

  const previous =
    ledger.snapshots[index - 1]?.holdings[fund.isin] === undefined ? undefined : ledger.snapshots[index - 1];
  // The first statement holds opening balances, so only its value can be fixed.
  const opening = index === 0;
  const asksWords = needsWords(holding, answer);
  const changes = drafts.flatMap((each) => (each.state === "changed" ? [each.correction] : []));
  const today = todayOnDevice();
  const movedTo = parseIsoDate(typed);
  const redated = movedTo !== null && movedTo !== date;
  const late = isLateDate(typed, today);
  const anything = changes.length > 0 || redated;
  const ready = anything && movedTo !== null && !late && drafts.every((each) => each.state !== "unready");
  const result = !anything || movedTo === null ? null : amendStatements(ledger, date, changes, "preview", movedTo);
  const moved = drafts.some((each) => each.state === "changed" && each.figures);
  const after = result?.ok === true && moved ? figuresOf(corrections, result.state, fund.isin) : null;
  const shown = after ?? fund;
  const closed = shown.status === "closed";
  const invested = fundInvested(closed, shown.latest);

  return (
    <form
      class="statement-fix"
      onSubmit={(event) => {
        event.preventDefault();
        if (!hidden && !props.locked && ready && result?.ok === true) props.onSave(changes, movedTo);
      }}
    >
      <p class="statement-fix-context">
        {props.isin !== undefined && <strong>{fund.name}</strong>}
        {previous !== undefined && (
          <span>
            {formatDateLong(previous.date)} to {formatDateLong(date)}
          </span>
        )}
      </p>
      <div class="statement-fix-column">
        <DateField
          id="fix-date"
          label="Statement date"
          hint="It is the date of every fund on this statement."
          value={typed}
          onDate={setTyped}
          notAfter={today}
          disabled={saving}
          error={typed === "" ? "Choose a full date." : undefined}
        />
        {props.isin === undefined && (
          <SelectField label="Fund" value={fund.isin} disabled={saving} onChange={setChosen}>
            {drafts.map((each) => (
              <option key={each.fund.isin} value={each.fund.isin}>
                {each.fund.name}
                {MARKS[each.state]}
              </option>
            ))}
          </SelectField>
        )}
        <div class="statement-fix-column" key={fund.isin}>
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
          {opening && (
            <p class="statement-fix-context">This is your first statement, so only its value can be fixed.</p>
          )}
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
              disabled={props.locked || !ready || result?.ok !== true}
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

function figuresOf(corrections: Corrections, ledger: LedgerState, isin: string): FixFund | null {
  return corrections.overviewOf(ledger).funds.find((fund) => fund.isin === isin) ?? null;
}
