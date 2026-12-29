import type { JSX } from "preact";
import { shownIsin } from "../../../../core/values/isin";
import { StatusTag } from "../../shared/controls/status-tag";
import { Field } from "../../shared/controls/field";
import type { PlanRow } from "../../../../core/statements/import-plan";
import { YesOrNo } from "../../shared/controls/choices/yes-or-no";
import { Presence } from "../../shared/ui/presence";
import { ShowWhen } from "../../shared/ui/show-when";
import { AmountField, isUnusableAmount } from "../../presentation/amount-field";
import { Amount } from "../../presentation/privacy/privacy";
import { Signed } from "../../presentation/figures/signed-figures";
import { type EuroCents, subtractCents } from "../../../../core/values/money";
import { type Answer, NOT_HELD_AGAIN, amount } from "./cash-answers";
import { type FoundMoney, FOUND_TEXT, countChanged, offeredAnswer } from "./money/found-money";
import { ShareWords } from "./money/share-words";
import "./styles/fund-cards.css";
import { LiveStatus } from "../../shared/controls/live-status";
import { Button } from "../../shared/controls/actions/button";

/** Said of the empty amount once the other one is given. With both empty the fund is still a question. */
const LEFT_EMPTY = { emptyMeans: "Left empty counts as 0,00." } as const;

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
  /** The ISIN the bank lists a fund under that the history knows by name. */
  readonly listedAs?: string | undefined;
  readonly answer: Answer;
  readonly error: string | undefined;
  readonly showMoney: boolean;
  readonly attempted: boolean;
  readonly locked: boolean;
  readonly prefix: string;
  readonly update: (isin: string, patch: Partial<Answer>) => void;
  /** What the files say about its money, with the amounts they fill in. */
  readonly found?: FoundMoney | undefined;
  /** What was put in before, where an earlier statement of the same import decides it; null while that is not answered. */
  readonly before?: EuroCents | null;
  /** The id of the words that say what money added and received are, where they stand under another prefix. */
  readonly help?: string;
}): JSX.Element {
  const { row, answer, error, showMoney, attempted, locked, prefix, update, found } = props;
  const before = props.before === undefined ? row.priorNetInvested : props.before;
  const help = props.help ?? `${prefix}-movement-help`;
  const offered = found === undefined ? {} : offeredAnswer(row, found);
  /** Said only while the field still holds what the files filled in. */
  const filled = offered.moneyIn !== undefined && answer.moneyIn === offered.moneyIn;
  const id = (suffix: string): string => `${prefix}-${suffix}-${row.isin}`;
  // What the amount typed for a fund seen for the first time means, before anything is saved.
  const paid =
    row.detected === "Opening" ? amount(answer.opening) : row.detected === "New" ? amount(answer.moneyIn) : null;
  const gain = paid === null ? null : subtractCents(row.value, paid);
  /** An answer above already says that no money is asked for here. */
  const settled =
    row.detected === "Reappeared"
      ? answer.reopen === false
      : row.detected === "Held" && row.value === 0 && answer.zero === "close";
  // The fund's one message sits at its foot; each amount that caused it is marked and points there.
  const wrong = attempted && error !== undefined;
  const checked = (text: string, mayBeEmpty: boolean, help?: string) => {
    const bothEmpty = answer.moneyIn.trim() === "" && answer.moneyOut.trim() === "";
    const invalid = wrong && !(mayBeEmpty && text.trim() === "" && !bothEmpty) && isUnusableAmount(text);
    return {
      invalid,
      placeholder: "0,00",
      describedBy:
        [invalid ? id("error") : undefined, help].filter((part) => part !== undefined).join(" ") || undefined,
    };
  };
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
          <span class="fund-card-meta">{shownIsin(row.isin) ?? props.listedAs ?? "No ISIN"}</span>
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
            // The title already says that this is the first statement, so the state is shown only when it tells something new.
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
                <Amount cents={before} />
              </dd>
            </div>
          </dl>
        )}

        {found !== undefined && (row.detected === "Opening" || row.detected === "New" || countChanged(found)) && (
          <ShareWords found={found} />
        )}
        {row.detected === "Opening" && (
          <AmountField
            id={id("opening")}
            label="Money you have put in so far"
            value={answer.opening}
            {...checked(answer.opening, false, `${prefix}-opening-help`)}
            onInput={(value) => {
              update(row.isin, { opening: value });
            }}
          />
        )}
        {row.detected === "New" && (
          <>
            <AmountField
              id={id("in")}
              label="Money you put in"
              hint={filled ? FOUND_TEXT.bought : "Include money switched in from another fund."}
              value={answer.moneyIn}
              {...checked(answer.moneyIn, false)}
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
        <ShowWhen value={gain === null ? null : { gain }}>
          {(result) => (
            <dl class="facts stacked">
              <div>
                <dt>{row.detected === "Opening" ? "Your gain so far" : "Gain since you bought it"}</dt>
                <dd>
                  <Signed cents={result.gain} />
                </dd>
              </div>
            </dl>
          )}
        </ShowWhen>
        {row.detected === "Missing" && (
          <>
            <p>This fund is not included in your update. Did you sell all of it?</p>
            <YesOrNo
              question={`Did you sell all of ${row.name}?`}
              value={answer.sold}
              onAnswer={(sold) => {
                update(row.isin, { sold });
              }}
            />
            <Presence show={answer.sold === "yes"}>{saleProceeds}</Presence>
          </>
        )}
        {row.detected === "Held" && row.value === 0 && (
          <>
            <p>This update lists the fund at zero value. Do you still hold it?</p>
            <YesOrNo
              question={`Do you still hold ${row.name}?`}
              value={answer.zero === "keep" ? "yes" : "no"}
              onAnswer={(held) => {
                update(row.isin, { zero: held === "yes" ? "keep" : "close" });
              }}
            />
            <Presence show={answer.zero === "close"}>{saleProceeds}</Presence>
          </>
        )}
        {row.detected === "Reappeared" && (
          <>
            <p>This fund was closed, and your update gives it a value. Do you hold it again?</p>
            <YesOrNo
              question={`Do you hold ${row.name} again?`}
              value={answer.reopen === null ? "" : answer.reopen ? "yes" : "no"}
              onAnswer={(held) => {
                update(row.isin, { reopen: held === "yes" });
              }}
            />
            {/* Once the person tried to go on, the fund's own message says the same. */}
            <ShowWhen value={answer.reopen === false && !wrong}>
              <p class="hint">{NOT_HELD_AGAIN}</p>
            </ShowWhen>
          </>
        )}
        <Presence show={showMoney && !settled}>
          <div class="cash-movements">
            <div class="cash-movement-fields">
              <AmountField
                id={id("in")}
                {...(answer.moneyOut.trim() === "" ? {} : LEFT_EMPTY)}
                label="Money added to this fund"
                {...(filled ? { hint: FOUND_TEXT.added } : {})}
                value={answer.moneyIn}
                {...checked(answer.moneyIn, true, help)}
                onInput={(value) => {
                  update(row.isin, { moneyIn: value });
                }}
              />
              <AmountField
                id={id("out")}
                {...(answer.moneyIn.trim() === "" ? {} : LEFT_EMPTY)}
                label="Money received from this fund"
                value={answer.moneyOut}
                {...checked(answer.moneyOut, true, help)}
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
