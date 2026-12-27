import type { JSX } from "preact";
import { shownIsin } from "../../../../core/values/isin";
import { StatusTag } from "../../shared/controls/status-tag";
import { CheckField } from "../../shared/controls/check-field";
import { Field } from "../../shared/controls/field";
import type { PlanRow } from "../../../../core/statements/import-plan";
import { RadioChoices } from "../../shared/controls/radio-choices";
import { Presence } from "../../shared/ui/presence";
import { ShowWhen } from "../../shared/ui/show-when";
import { AmountField, isUnusableAmount } from "../../presentation/amount-field";
import { Amount } from "../../presentation/privacy/privacy";
import { type Answer, amount } from "./cash-answers";
import { isUnreadableFigure } from "./shares/italian-decimal";
import { LastShares } from "./shares/last-shares";
import { type ShareReview, sharesToAsk } from "./shares/share-answers";
import "./styles/fund-cards.css";
import { LiveStatus } from "../../shared/controls/live-status";
import { Button } from "../../shared/controls/actions/button";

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
  /** Present for a statement typed by hand: a fund money moved for is asked for its shares when they were left empty. */
  readonly shares: ShareReview | undefined;
  readonly update: (isin: string, patch: Partial<Answer>) => void;
}): JSX.Element {
  const { row, answer, error, showMoney, attempted, locked, prefix, update } = props;
  const id = (suffix: string): string => `${prefix}-${suffix}-${row.isin}`;
  // The fund's one message sits at its foot; each amount that caused it is marked and points there.
  const wrong = attempted && error !== undefined;
  const checked = (text: string, mayBeEmpty: boolean, help?: string) => {
    const invalid = wrong && !(mayBeEmpty && text.trim() === "") && isUnusableAmount(text);
    return {
      invalid,
      placeholder: "0,00",
      describedBy:
        [invalid ? id("error") : undefined, help].filter((part) => part !== undefined).join(" ") || undefined,
    };
  };
  const asked = sharesToAsk(props.shares, row.isin, {
    bought: (amount(answer.moneyIn) ?? 0) > 0,
    sold: (amount(answer.moneyOut) ?? 0) > 0,
  });
  const lastShares = props.shares?.last[row.isin]?.shares ?? null;
  const unreadable = (text: string) =>
    wrong && isUnreadableFigure(text) ? { invalid: true, describedBy: id("error") } : {};
  // Asked once the fund is known to be fully sold, whether it left the statement or stayed at zero value.
  const saleProceeds = (
    <AmountField
      id={id("sale-proceeds")}
      label="Total money received from the sale"
      hint="Enter the actual total paid to you when you sold the fund, not just the profit. Enter 0 if nothing was received."
      value={answer.moneyOut}
      {...checked(answer.moneyOut, false)}
      onInput={(value) => {
        update(row.isin, { moneyOut: value });
      }}
    />
  );
  return (
    <div
      class="fund-question"
      role="group"
      aria-labelledby={id("title")}
      data-invalid={wrong}
      aria-describedby={wrong ? id("error") : undefined}
    >
      {/* The Portfolio's fund card, adapted: a tinted top with the fund's names on the left and its value over its state
          on the right (holdings-list.tsx, portfolio-mobile-redesign.md), then an unfilled part for its one question. */}
      <div class="fund-card-top">
        <span class="fund-card-id">
          <span class="fund-card-name" id={id("title")}>
            {row.name}
          </span>
          <span class="fund-card-meta">{shownIsin(row.isin) ?? "No ISIN"}</span>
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
            row.detected !== "Opening" && <StatusTag class="fund-card-state">{DETECTION_TEXT[row.detected]}</StatusTag>
          }
        </span>
      </div>
      {/* The group above has the name; this only turns every control off together. */}
      <fieldset class="fund-question-body" role="presentation" disabled={locked}>
        {row.detected !== "Opening" && (
          <dl class="facts stacked fund-card-before">
            <div>
              <dt>Net invested before</dt>
              <dd>
                <Amount cents={row.priorNetInvested} />
              </dd>
            </div>
          </dl>
        )}

        {row.detected === "Opening" && (
          <AmountField
            id={id("opening")}
            emptyMeans="Left empty counts as 0,00."
            label="Net invested on this date"
            value={answer.opening}
            {...checked(answer.opening, true, `${prefix}-opening-help`)}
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
              {...checked(answer.moneyIn, true)}
              onInput={(value) => {
                update(row.isin, { moneyIn: value });
              }}
            />
            <Field id={id("name")} label="Short name (optional)">
              {(control) => (
                <input
                  {...control}
                  type="text"
                  value={answer.name}
                  onInput={(event) => {
                    update(row.isin, { name: event.currentTarget.value });
                  }}
                />
              )}
            </Field>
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
            <Presence show={answer.sold === "yes"}>{saleProceeds}</Presence>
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
            <Presence show={answer.zero === "close"}>{saleProceeds}</Presence>
          </>
        )}
        {row.detected === "Reappeared" && (
          <CheckField
            checked={answer.reopen}
            onCheck={(reopen) => {
              update(row.isin, { reopen });
            }}
          >
            This fund is held again
          </CheckField>
        )}
        <Presence show={showMoney && !(row.detected === "Held" && row.value === 0 && answer.zero === "close")}>
          <div class="cash-movements">
            <div class="cash-movement-fields">
              <AmountField
                id={id("in")}
                emptyMeans="Left empty counts as 0,00."
                label="Money added to this fund"
                value={answer.moneyIn}
                {...checked(answer.moneyIn, true, `${prefix}-movement-help`)}
                onInput={(value) => {
                  update(row.isin, { moneyIn: value });
                }}
              />
              <AmountField
                id={id("out")}
                emptyMeans="Left empty counts as 0,00."
                label="Money received from this fund"
                value={answer.moneyOut}
                {...checked(answer.moneyOut, true, `${prefix}-movement-help`)}
                onInput={(value) => {
                  update(row.isin, { moneyOut: value });
                }}
              />
            </div>
            <Button
              disabled={locked || (amount(answer.moneyIn) === 0 && amount(answer.moneyOut) === 0)}
              onClick={() => {
                update(row.isin, { moneyIn: "0", moneyOut: "0" });
              }}
            >
              No money moved for this fund
            </Button>
            <Presence show={asked.shares || asked.cost}>
              <div class="cash-movement-fields cash-movement-shares">
                {asked.shares && (
                  <Field
                    id={id("shares")}
                    label="Shares held now"
                    hint="Money moved, so this may have changed. Left empty, this date shows no value per share."
                    note={
                      <ShowWhen value={answer.shares.trim() === "" ? lastShares : null}>
                        {(count) => (
                          <LastShares
                            fund={row.name}
                            shares={count}
                            onUse={() => {
                              document.getElementById(id("shares"))?.focus();
                              update(row.isin, { shares: count });
                            }}
                          />
                        )}
                      </ShowWhen>
                    }
                    {...unreadable(answer.shares)}
                  >
                    {(control) => (
                      <input
                        {...control}
                        type="text"
                        inputMode="decimal"
                        autoComplete="off"
                        value={answer.shares}
                        onInput={(event) => {
                          update(row.isin, { shares: event.currentTarget.value });
                        }}
                      />
                    )}
                  </Field>
                )}
                {asked.cost && (
                  <AmountField
                    id={id("cost")}
                    label="Cost per share now"
                    hint="What one share cost you on average, in euros, after what you added."
                    value={answer.cost}
                    {...unreadable(answer.cost)}
                    onInput={(value) => {
                      update(row.isin, { cost: value });
                    }}
                  />
                )}
              </div>
            </Presence>
          </div>
        </Presence>
        <ShowWhen value={attempted && error}>
          {(error) => (
            <LiveStatus id={id("error")} class="field-error" urgent>
              {error}
            </LiveStatus>
          )}
        </ShowWhen>
      </fieldset>
    </div>
  );
}
