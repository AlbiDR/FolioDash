import type { JSX } from "preact";
import { useId } from "preact/hooks";
import { type IsoDate, formatDateLong } from "../../../../../core/values/iso-date";
import { DateField, todayOnDevice } from "../../../presentation/date-field";
import { Button } from "../../../shared/controls/actions/button";
import { CheckField } from "../../../shared/controls/choices/check-field";
import { Notice } from "../../../shared/controls/notice";
import { LiveStatus } from "../../../shared/controls/live-status";
import { AnswerBoxes } from "../../../shared/controls/choices/radio-choices";
import { ShowWhen } from "../../../shared/ui/show-when";
import { EarlierMistake } from "../steps/earlier-mistake";
import type { ManualDraft, ManualPath } from "./manual-path";

const QUESTION = "Did you buy or sell any funds?";
const ANSWERS = [
  ["no", "No, only the prices changed", "You still have the same shares"],
  ["yes", "Yes, in some funds", "Bought, sold, switched or got a payout"],
] as const;

/**
 * The first step: whether anything was bought or sold since the last statement, in which funds, and the day. No answer is
 * chosen for the person.
 */
export function MoneyStep(props: {
  readonly headingId: string;
  readonly draft: ManualDraft;
  readonly path: ManualPath;
  /** The last statement's date, or undefined when this is the first one. */
  readonly since: IsoDate | undefined;
  /** The day is before the last statement, and this opens the list it can be added in. */
  readonly onOlder?: ((day: string) => void) | undefined;
  /** The step was refused, so what it waits for is said. */
  readonly refused: boolean;
  readonly change: (patch: Partial<Pick<ManualDraft, "date" | "moneyMoved">>) => void;
  readonly onTick: (isin: string, moved: boolean) => void;
  readonly onBought: (bought: boolean) => void;
  readonly onContinue: () => void;
}): JSX.Element {
  const { draft, path, refused, since } = props;
  const id = useId();
  const waiting = refused ? path.waiting : {};
  const held = path.entries.flatMap((entry) => (entry.kind === "held" ? [entry] : []));
  const missing = (part: "answer" | "funds") => ({
    "aria-invalid": waiting[part] === undefined ? undefined : ("true" as const),
    "aria-describedby": waiting[part] === undefined ? undefined : `${id}-${part}`,
  });
  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        props.onContinue();
      }}
    >
      <header>
        <h3 id={props.headingId} tabIndex={-1}>
          {since === undefined ? "Your first statement" : QUESTION}
        </h3>
        <p class="hint">
          {since === undefined
            ? "Choose the day. Then enter each fund you hold: what you have put in and what it is worth."
            : `Since your last statement, on ${formatDateLong(since)}.`}
        </p>
      </header>
      {since !== undefined && (
        <fieldset class="choice" {...missing("answer")}>
          <legend class="visually-hidden">{QUESTION}</legend>
          <AnswerBoxes
            name={`${id}-moved`}
            value={draft.moneyMoved}
            choices={ANSWERS}
            onChoose={(moneyMoved) => {
              props.change({ moneyMoved });
            }}
            within={
              <ShowWhen value={draft.moneyMoved === "yes"}>
                <fieldset class="choice manual-which" {...missing("funds")}>
                  <legend class="visually-hidden">In which funds?</legend>
                  <div class="manual-which-funds">
                    {held.map((entry) => (
                      <CheckField
                        key={entry.id}
                        checked={entry.moved}
                        onCheck={(moved) => {
                          props.onTick(entry.fund.isin, moved);
                        }}
                      >
                        <span data-travels={entry.fund.isin}>{entry.fund.name}</span>
                      </CheckField>
                    ))}
                    <CheckField checked={draft.bought} onCheck={props.onBought}>
                      A fund I did not have before
                    </CheckField>
                  </div>
                  <ShowWhen value={waiting.funds}>
                    {(words) => (
                      <LiveStatus id={`${id}-funds`} class="field-error" urgent>
                        {words}
                      </LiveStatus>
                    )}
                  </ShowWhen>
                  <p class="hint">For a switch, tick both funds.</p>
                  <EarlierMistake />
                </fieldset>
              </ShowWhen>
            }
          />
          <ShowWhen value={waiting.answer}>
            {(words) => (
              <LiveStatus id={`${id}-answer`} class="field-error" urgent>
                {words}
              </LiveStatus>
            )}
          </ShowWhen>
        </fieldset>
      )}
      <DateField
        id="manual-date"
        label="Statement date"
        hint="The day your values are from. It is today unless you change it."
        value={draft.date}
        onDate={(date) => {
          props.change({ date });
        }}
        notAfter={todayOnDevice()}
        error={waiting.date}
      />
      <ShowWhen value={props.onOlder}>
        {(open) => (
          <Notice
            tone="info"
            role="static"
            level={4}
            title="This day is before your last statement"
            action={
              <Button
                onClick={() => {
                  open(draft.date);
                }}
              >
                Type this older month
              </Button>
            }
          >
            <p>It goes into your history at its own place. What you typed here stays.</p>
          </Notice>
        )}
      </ShowWhen>
      <div class="step-actions">
        <Button level="primary" type="submit">
          Continue
        </Button>
      </div>
    </form>
  );
}
