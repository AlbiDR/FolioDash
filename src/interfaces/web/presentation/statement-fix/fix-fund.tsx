import type { JSX } from "preact";
import { type Holding, MAX_COMMENT_LENGTH } from "../../../../core/portfolio/ledger";
import type { TakingOff } from "../../../../core/statements/amending/take-off";
import { ZERO_CENTS } from "../../../../core/values/money";
import { Button } from "../../shared/controls/actions/button";
import { Field } from "../../shared/controls/field";
import { RangeSelector } from "../../shared/ui/range-selector";
import { ShowWhen } from "../../shared/ui/show-when";
import { AmountField } from "../amount-field";
import { Amount } from "../privacy/privacy";
import { wrongAmount } from "./fix-added";
import { answeredOpening, type Fate, type FixAnswer, needsWords, type Way } from "./fix-answer";
import { TakenOff } from "./taking-off";

const WAYS = [
  { id: "none", label: "No" },
  { id: "in", label: "Put in" },
  { id: "out", label: "Took out" },
] as const;

/** Keeps the amount typed for the other direction, so a wrong choice of direction costs one press. */
function turned(answer: FixAnswer, way: Way): FixAnswer {
  return {
    ...answer,
    way,
    added: way === "in" && answer.added === "" ? answer.received : answer.added,
    received: way === "out" && answer.received === "" ? answer.added : answer.received,
  };
}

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
  readonly onFate: (fate: Fate | undefined) => void;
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

function PutIn(props: FundProps & { readonly label: string }): JSX.Element {
  const { answer, saving, onAnswer } = props;
  return (
    <AmountField
      id="fix-added"
      label={props.label}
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

/** What was got back for a sale. Nothing got back is a sale for nothing, and is typed as 0. */
function GotBack(props: FundProps): JSX.Element {
  const { answer, saving, onAnswer } = props;
  return (
    <AmountField
      id="fix-received"
      label="What you got back"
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

function Money(props: FundProps): JSX.Element {
  const { answer, saving, onAnswer } = props;
  const amount = (id: string, label: string, part: "added" | "received") => (
    <AmountField
      id={id}
      label={label}
      currency="sign"
      value={answer[part]}
      disabled={saving}
      onInput={(typed) => {
        onAnswer({ ...answer, [part]: typed });
      }}
      error={wrongAmount(answer[part])}
    />
  );
  return (
    <fieldset class="statement-fix-question">
      <legend>Did you put money in or take it out?</legend>
      <RangeSelector
        label="Did you put money in or take it out?"
        value={answer.way === "both" ? "" : answer.way}
        onChange={(way) => {
          onAnswer(turned(answer, way));
        }}
        options={WAYS}
      />
      <ShowWhen value={answer.way === "in" || answer.way === "both"}>
        {() => amount("fix-added", "Amount you put in", "added")}
      </ShowWhen>
      <ShowWhen value={answer.way === "out" || answer.way === "both"}>
        {() => amount("fix-received", "Amount you took out", "received")}
      </ShowWhen>
    </fieldset>
  );
}

function Choice(
  props: FundProps & {
    readonly fate: Fate | undefined;
    readonly words: string;
    /** The words this button answers, heard with it because focus lands on it and not on them. */
    readonly describedBy?: string;
    /** Beside the button: why the choice that would stand under it is not offered. */
    readonly aside?: string | undefined;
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
      {props.aside !== undefined && <p class="hint statement-fix-aside">{props.aside}</p>}
    </div>
  );
}

/** A sale or a repurchase being recorded, or a fund being taken off: what that asks for, and the way back. */
function Fated(props: FundProps): JSX.Element {
  const { answer } = props;
  if (answer.fate === "removed")
    return (
      <>
        <TakenOff id="fix-taken-off" taking={props.taking} opening={props.opening} />
        <Choice {...props} fate={undefined} words="Keep it" describedBy="fix-taken-off" />
      </>
    );
  if (answer.fate === "sold")
    return (
      <>
        <p class="statement-fix-context">
          <span>
            Sold: its value becomes <Amount cents={ZERO_CENTS} />.
          </span>
        </p>
        {paysIn(answer) && <PutIn {...props} label="Amount you put in" />}
        <ShowWhen value={props.holding.moneyOut === 0 ? undefined : props.holding.moneyOut}>
          {(cents) => (
            <p class="statement-fix-context">
              <span>
                You already recorded <Amount cents={cents} /> taken out. Enter everything you got back.
              </span>
            </p>
          )}
        </ShowWhen>
        <GotBack {...props} />
        <Choice {...props} fate={undefined} words="I did not sell it" />
      </>
    );
  if (answer.fate === "rebought")
    return (
      <>
        <Value {...props} />
        <PutIn {...props} label="You paid" />
        <Choice {...props} fate={undefined} words="I did not buy it" />
      </>
    );
  return (
    <>
      <Value {...props} />
      <Money {...props} />
      <Choice {...props} fate={undefined} words="I did sell it" />
    </>
  );
}

/** One fund of the statement: its figures, whether it was sold or bought again, and whether it belongs there at all. */
export function FixFundFields(props: FundProps): JSX.Element {
  const { holding, answer, opening, newest, saving, onAnswer } = props;
  if (answer.fate !== undefined) return <Fated {...props} />;
  const asksWords = needsWords(holding, answer);
  const sale = newest && holding.action === "Close";
  const bare = sale && holding.moneyIn === 0;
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
      {holding.status !== "closed" && <Value {...props} />}
      {opening && <Opening {...props} />}
      {newest && holding.action === "Closed" && (
        <p class="statement-fix-context">This fund was already sold on this statement.</p>
      )}
      {bare && <GotBack {...props} />}
      {!opening && !bare && <Money {...props} />}
      {words}
      {newest && !opening && holding.action === "Keep" && (
        <Choice
          {...props}
          fate="sold"
          words="I sold all of it"
          aside={
            props.taking.outcome === "refused" && props.taking.why === "listed-before"
              ? "You already had it, so it can't be removed."
              : undefined
          }
        />
      )}
      {sale && <Choice {...props} fate="kept" words="I did not sell it" />}
      {newest && !opening && holding.action === "Closed" && (
        <Choice {...props} fate="rebought" words="I bought it again" />
      )}
      {props.taking.outcome === "refused" && props.taking.why === "sold-next" && (
        <p class="statement-fix-context">{props.taking.message}</p>
      )}
      {props.taking.outcome !== "refused" && <Choice {...props} fate="removed" words="This fund should not be here" />}
    </>
  );
}
