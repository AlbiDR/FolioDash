import type { JSX } from "preact";
import type { PlanRow } from "../../../../core/statements/import-plan";
import { RadioChoices } from "../../shared/controls/radio-choices";
import { Presence } from "../../shared/ui/presence";
import { Amount, useMaskedAmountInput } from "../../presentation/privacy/privacy";
import { type Answer, amount } from "./cash-answers";
import "./styles/fund-cards.css";

function AmountField(props: {
  readonly id: string;
  readonly label: string;
  readonly value: string;
  readonly hint?: string;
  /** A field that may stay empty says what empty means, so leaving it is a choice that can be seen and remembered. */
  readonly emptyMeans?: string;
  /** One explanation shown once for a whole group of fields, instead of the same text under each fund. */
  readonly describedBy?: string;
  readonly onInput: (value: string) => void;
}): JSX.Element {
  const maskedAmount = useMaskedAmountInput();
  return (
    <div class="field">
      <label for={props.id}>
        {props.label} <span class="cash-currency">(EUR)</span>
      </label>
      <input
        id={props.id}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        placeholder="0,00"
        aria-describedby={props.hint === undefined ? props.describedBy : `${props.id}-hint`}
        {...maskedAmount(props.value)}
        onInput={(event) => {
          props.onInput(event.currentTarget.value);
        }}
      />
      {props.emptyMeans !== undefined && props.value.trim() === "" && (
        <p class="hint field-empty-note">{props.emptyMeans}</p>
      )}
      {props.hint !== undefined && (
        <p id={`${props.id}-hint`} class="hint cash-field-help">
          {props.hint}
        </p>
      )}
    </div>
  );
}

const SOLD_CHOICES = [
  ["yes", "Yes, fully sold"],
  ["no", "No, I did not sell it"],
] as const;
const ZERO_CHOICES = [
  ["keep", "Keep it active at zero"],
  ["close", "It was fully sold"],
] as const;

const DETECTION_TEXT: Readonly<Record<PlanRow["detected"], string>> = {
  Opening: "Starting balance",
  New: "New fund",
  Held: "Still held",
  Missing: "Not included in this update",
  Reappeared: "Closed before, held again",
  Closed: "Closed earlier",
};

export function FundQuestion(props: {
  readonly row: PlanRow;
  readonly answer: Answer;
  readonly error: string | undefined;
  readonly showMoney: boolean;
  readonly attempted: boolean;
  readonly locked: boolean;
  readonly prefix: string;
  readonly update: (isin: string, patch: Partial<Answer>) => void;
}): JSX.Element {
  const { row, answer, error, showMoney, attempted, locked, prefix, update } = props;
  const id = (suffix: string): string => `${prefix}-${suffix}-${row.isin}`;
  // Asked once the fund is known to be fully sold, whether it left the statement or stayed at zero value.
  const saleProceeds = (
    <AmountField
      id={id("sale-proceeds")}
      label="Total money received from the sale"
      hint="Enter the actual total paid to you when you sold the fund, not just the profit. Enter 0 if nothing was received."
      value={answer.moneyOut}
      onInput={(value) => {
        update(row.isin, { moneyOut: value });
      }}
    />
  );
  const compact = row.detected === "Held" && !showMoney;
  return (
    <fieldset
      class="fund-question"
      data-compact={compact ? "true" : undefined}
      disabled={locked}
      data-invalid={attempted && error !== undefined}
      aria-describedby={attempted && error !== undefined ? id("error") : undefined}
    >
      {compact ? (
        <legend>
          {row.name} <span class="isin">{row.isin}</span> <span class="tag">{DETECTION_TEXT[row.detected]}</span>
        </legend>
      ) : (
        // The Portfolio's fund card, adapted: a tinted top with the fund's names on the left and its value over its state
        // on the right (holdings-list.tsx, portfolio-mobile-redesign.md), then an unfilled part holding the one question.
        <legend class="fund-card-top">
          <span class="fund-card-id">
            <span class="fund-card-name">{row.name}</span>
            <span class="fund-card-meta">{row.isin}</span>
          </span>
          <span class="fund-card-headline">
            <span class="fund-card-value">
              {row.detected === "Missing" || row.detected === "Closed" ? (
                "No value"
              ) : (
                <>
                  <span class="visually-hidden">Market value </span>
                  <Amount cents={row.value} />
                </>
              )}
            </span>
            {
              // The title already says "Starting balances", so the state is shown only when it tells something new.
              row.detected !== "Opening" && <span class="fund-card-state">{DETECTION_TEXT[row.detected]}</span>
            }
          </span>
        </legend>
      )}
      {!compact && row.detected !== "Opening" && (
        <p class="hint fund-card-before">
          Net invested before <Amount cents={row.priorNetInvested} />
        </p>
      )}

      {row.detected === "Opening" && (
        <AmountField
          id={id("opening")}
          emptyMeans="Left empty counts as 0,00."
          label="Net invested on this date"
          describedBy={`${prefix}-opening-help`}
          value={answer.opening}
          onInput={(value) => {
            update(row.isin, { opening: value });
          }}
        />
      )}
      {row.detected === "New" && (
        <>
          <AmountField
            id={id("in")}
            emptyMeans="Left empty counts as 0,00."
            label="Money added to this fund"
            hint="Total invested in this new fund during the period, including money switched in from another fund. Enter 0 if none."
            value={answer.moneyIn}
            onInput={(value) => {
              update(row.isin, { moneyIn: value });
            }}
          />
          <div class="field">
            <label for={id("name")}>Short name (optional)</label>
            <input
              id={id("name")}
              type="text"
              value={answer.name}
              onInput={(event) => {
                update(row.isin, { name: event.currentTarget.value });
              }}
            />
          </div>
        </>
      )}
      {row.detected === "Missing" && (
        <>
          <p>This fund is not included in your update. Did you sell all of it?</p>
          <RadioChoices
            name={id("sold")}
            value={answer.sold}
            choices={SOLD_CHOICES}
            onChoose={(sold) => {
              update(row.isin, { sold });
            }}
          />
          {answer.sold === "yes" && saleProceeds}
        </>
      )}
      {row.detected === "Held" && row.value === 0 && (
        <>
          <p>This update lists the fund at zero value. Do you still hold it?</p>
          <RadioChoices
            name={id("zero")}
            value={answer.zero}
            choices={ZERO_CHOICES}
            onChoose={(zero) => {
              update(row.isin, { zero });
            }}
          />
          {answer.zero === "close" && saleProceeds}
        </>
      )}
      {row.detected === "Reappeared" && (
        <label>
          <input
            type="checkbox"
            checked={answer.reopen}
            onChange={(event) => {
              update(row.isin, { reopen: event.currentTarget.checked });
            }}
          />{" "}
          This fund is held again
        </label>
      )}
      <Presence show={showMoney && !(row.detected === "Held" && row.value === 0 && answer.zero === "close")}>
        <div class="cash-movements">
          <div class="cash-movement-fields">
            <AmountField
              id={id("in")}
              emptyMeans="Left empty counts as 0,00."
              label="Money added to this fund"
              describedBy={`${prefix}-movement-help`}
              value={answer.moneyIn}
              onInput={(value) => {
                update(row.isin, { moneyIn: value });
              }}
            />
            <AmountField
              id={id("out")}
              emptyMeans="Left empty counts as 0,00."
              label="Money received from this fund"
              describedBy={`${prefix}-movement-help`}
              value={answer.moneyOut}
              onInput={(value) => {
                update(row.isin, { moneyOut: value });
              }}
            />
          </div>
          <button
            type="button"
            class="link-button"
            disabled={locked || (amount(answer.moneyIn) === 0 && amount(answer.moneyOut) === 0)}
            onClick={() => {
              update(row.isin, { moneyIn: "0", moneyOut: "0" });
            }}
          >
            No money moved for this fund
          </button>
        </div>
      </Presence>
      <Presence show={error !== undefined && attempted}>
        {error !== undefined && attempted && (
          <p id={id("error")} class="field-error" role="alert">
            {error}
          </p>
        )}
      </Presence>
    </fieldset>
  );
}
