import type { JSX } from "preact";
import { type Holding, MAX_COMMENT_LENGTH } from "../../../../core/portfolio/ledger";
import type { TakingOff } from "../../../../core/statements/amending/take-off";
import { ZERO_CENTS } from "../../../../core/values/money";
import { Button } from "../../shared/controls/actions/button";
import { YesOrNo } from "../../shared/controls/choices/yes-or-no";
import { Field } from "../../shared/controls/field";
import { RangeSelector } from "../../shared/ui/range-selector";
import { ShowWhen } from "../../shared/ui/show-when";
import { AmountField } from "../amount-field";
import { Amount } from "../privacy/privacy";
import { wrongAmount } from "./fix-added";
import { answeredOpening, type Fate, type FixAnswer, needsWords, type Trade, turned } from "./fix-answer";
import { TakenOff } from "./taking-off";

const TRADES = [
  { id: "none", label: "No" },
  { id: "in", label: "Bought" },
  { id: "out", label: "Sold" },
  { id: "both", label: "Both" },
] as const;
/** Selling all of a fund is recorded on the newest statement only, and only for a fund still held there. */
const TRADES_TO_THE_END = [...TRADES, { id: "soldAll", label: "Sold all" }] as const;
const TRADE_QUESTION = "Did you buy or sell this fund?";
const PAID_LATER = "Did this fund pay you anything after you sold it?";

interface FundProps {
  readonly holding: Holding;
  readonly answer: FixAnswer;
  /** The first statement holds opening balances: no money moved on it, and nothing was sold. */
  readonly opening: boolean;
  /** Selling and buying again are recorded on the newest one only. */
  readonly newest: boolean;
  /** What taking the fund off this statement would do, or why it cannot be taken off. */
  readonly taking: TakingOff;
  readonly saving: boolean;
  readonly onAnswer: (next: FixAnswer) => void;
  /** Says what happened to the fund, or with nothing goes back to what is saved. */
  readonly onFate: (fate: Exclude<Fate, "sold"> | undefined) => void;
  /** Answers whether the fund was bought or sold. Focus stays on the answer. */
  readonly onTrade: (trade: Trade) => void;
}

function Value(props: FundProps): JSX.Element {
  const { answer, saving, onAnswer } = props;
  return (
    <AmountField
      id="fix-value"
      label="Value on this statement"
      currency="sign"
      value={answer.value}
      disabled={saving}
      onInput={(value) => {
        onAnswer({ ...answer, value });
      }}
      error={wrongAmount(answer.value)}
    />
  );
}

/** What had been put in by the first statement: the opening amount that every later figure starts from. */
function Opening(props: FundProps): JSX.Element {
  const { holding, answer, saving, onAnswer } = props;
  const saved = answeredOpening(holding, answer) === holding.netInvested;
  return (
    <AmountField
      id="fix-opening"
      label="Money you had put in by then"
      currency="sign"
      value={answer.opening}
      disabled={saving}
      onInput={(opening) => {
        onAnswer({ ...answer, opening });
      }}
      error={saved ? undefined : wrongAmount(answer.opening)}
      hint={
        holding.netInvested < 0 && saved
          ? "Below zero: you had taken out more than you put in."
          : "Less anything you had taken out."
      }
    />
  );
}

const paysIn = (answer: FixAnswer): boolean => answer.way === "in" || answer.way === "both";

function Paid(props: FundProps): JSX.Element {
  const { answer, saving, onAnswer } = props;
  return (
    <AmountField
      id="fix-added"
      label="You paid"
      currency="sign"
      value={answer.added}
      disabled={saving}
      onInput={(added) => {
        onAnswer({ ...answer, added });
      }}
      error={wrongAmount(answer.added)}
    />
  );
}

/** What was received for a sale. Nothing received is a sale for nothing, and is typed as 0. */
function Received(props: FundProps): JSX.Element {
  const { answer, saving, onAnswer } = props;
  return (
    <AmountField
      id="fix-received"
      label="You received"
      hint="The whole amount, not only the profit."
      currency="sign"
      value={answer.received}
      disabled={saving}
      onInput={(received) => {
        onAnswer({ ...answer, way: paysIn(answer) ? "both" : "out", received });
      }}
      error={wrongAmount(answer.received)}
    />
  );
}

/** What happened to a fund held on the statement, then only the amounts that belong to it. */
function Traded(props: FundProps): JSX.Element {
  const { holding, answer } = props;
  const soldAll = answer.fate === "sold";
  const canEnd = props.newest && holding.action === "Keep";
  return (
    <fieldset class="statement-fix-question" disabled={props.saving}>
      <legend>{TRADE_QUESTION}</legend>
      <p class="statement-fix-context">Switches and payouts count too. A payout goes under Sold.</p>
      <RangeSelector
        label={TRADE_QUESTION}
        value={soldAll ? "soldAll" : answer.way}
        onChange={props.onTrade}
        options={canEnd ? TRADES_TO_THE_END : TRADES}
      />
      <ShowWhen value={soldAll}>
        <p class="statement-fix-context">
          <span>
            Its value becomes <Amount cents={ZERO_CENTS} />.
          </span>
        </p>
      </ShowWhen>
      <ShowWhen value={soldAll && holding.moneyOut !== 0 ? holding.moneyOut : undefined}>
        {(cents) => (
          <p class="statement-fix-context">
            <span>
              You already recorded <Amount cents={cents} /> received. Enter everything you received.
            </span>
          </p>
        )}
      </ShowWhen>
      <ShowWhen value={paysIn(answer)}>{() => <Paid {...props} />}</ShowWhen>
      <ShowWhen value={soldAll || answer.way === "out" || answer.way === "both"}>
        {() => <Received {...props} />}
      </ShowWhen>
    </fieldset>
  );
}

/** A fund sold on an earlier statement can still pay out, and nothing else can happen to it but being bought again. */
function PaidLater(props: FundProps): JSX.Element {
  const { answer, onAnswer } = props;
  const paid = answer.way === "out";
  return (
    <fieldset class="statement-fix-question" disabled={props.saving}>
      <legend>{PAID_LATER}</legend>
      <YesOrNo
        question={PAID_LATER}
        value={paid ? "yes" : "no"}
        onAnswer={(said) => {
          onAnswer(turned(answer, said === "yes" ? "out" : "none"));
        }}
      />
      <ShowWhen value={paid}>{() => <Received {...props} />}</ShowWhen>
    </fieldset>
  );
}

function Choice(
  props: FundProps & {
    readonly fate: Exclude<Fate, "sold"> | undefined;
    readonly words: string;
    /** The words this button answers, heard with it because focus lands on it and not on them. */
    readonly describedBy?: string;
  },
): JSX.Element {
  return (
    <div class="statement-fix-choices">
      <Button
        id="fix-choice"
        aria-describedby={props.describedBy}
        disabled={props.saving}
        onClick={() => {
          props.onFate(props.fate);
        }}
      >
        {props.words}
      </Button>
    </div>
  );
}

/** A sale taken back or a repurchase being recorded, or a fund being taken off: what that asks for, and the way back. */
function Fated(props: FundProps): JSX.Element {
  const { answer } = props;
  if (answer.fate === "removed")
    return (
      <>
        <TakenOff id="fix-taken-off" taking={props.taking} opening={props.opening} />
        <Choice {...props} fate={undefined} words="Keep it" describedBy="fix-taken-off" />
      </>
    );
  if (answer.fate === "rebought")
    return (
      <>
        <Value {...props} />
        <Paid {...props} />
        <Choice {...props} fate={undefined} words="I did not buy it" />
      </>
    );
  return (
    <>
      <Value {...props} />
      <Traded {...props} />
      <Choice {...props} fate={undefined} words="I did sell it" />
    </>
  );
}

/** One fund of the statement: its figures, whether it was sold or bought again, and whether it belongs there at all. */
export function FixFundFields(props: FundProps): JSX.Element {
  const { holding, answer, opening, newest, saving, onAnswer } = props;
  if (answer.fate !== undefined && answer.fate !== "sold") return <Fated {...props} />;
  const soldAll = answer.fate === "sold";
  const asksWords = needsWords(holding, answer);
  const sale = holding.action === "Close";
  const listedBefore = props.taking.outcome === "refused" && props.taking.why === "listed-before";
  const words = (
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
                onAnswer({ ...answer, comment: event.currentTarget.value });
              }}
            />
          )}
        </Field>
      )}
    </ShowWhen>
  );
  return (
    <>
      <ShowWhen value={holding.status !== "closed" && !soldAll}>{() => <Value {...props} />}</ShowWhen>
      {opening && <Opening {...props} />}
      {newest && holding.action === "Closed" && (
        <p class="statement-fix-context">This fund was already sold on this statement.</p>
      )}
      {sale && paysIn(answer) && <Paid {...props} />}
      {sale && <Received {...props} />}
      {holding.action === "Closed" && <PaidLater {...props} />}
      {!opening && holding.status !== "closed" && <Traded {...props} />}
      {words}
      {newest && sale && <Choice {...props} fate="kept" words="I did not sell it" />}
      {newest && !opening && holding.action === "Closed" && (
        <Choice {...props} fate="rebought" words="I bought it again" />
      )}
      {newest && !opening && !soldAll && holding.action === "Keep" && listedBefore && (
        <p class="statement-fix-context">You already had this fund, so it can't be removed.</p>
      )}
      {!soldAll && props.taking.outcome === "refused" && props.taking.why === "sold-next" && (
        <p class="statement-fix-context">{props.taking.message}</p>
      )}
      {!soldAll && props.taking.outcome !== "refused" && (
        <Choice {...props} fate="removed" words="This fund should not be here" />
      )}
    </>
  );
}
