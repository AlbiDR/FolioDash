import type { JSX } from "preact";
import { useId } from "preact/hooks";
import type { ComponentChildren } from "preact";
import type { Snapshot } from "../../../../../core/portfolio/ledger";
import { formatDayMonth } from "../../../../../core/values/iso-date";
import { Amount } from "../../../presentation/privacy/privacy";
import { Button } from "../../../shared/controls/actions/button";
import { PickMany } from "../../../shared/controls/choices/pick-many";
import { Notice } from "../../../shared/controls/notice";
import { LiveStatus } from "../../../shared/controls/live-status";
import { YesOrNo } from "../../../shared/controls/choices/yes-or-no";
import { ShowWhen } from "../../../shared/ui/show-when";
import { bySize, type FundColors, FundMark, LastStatementCard } from "./last-statement-card";
import type { ManualDraft, ManualPath } from "./manual-path";
import { StatementDate } from "./statement-date";

/**
 * The first step: whether anything was bought or sold since the last statement, in which funds, and the day. No answer is
 * chosen for the person.
 */
export function MoneyStep(props: {
  readonly headingId: string;
  readonly draft: ManualDraft;
  readonly path: ManualPath;
  /** The last statement, or undefined when this is the first one. */
  readonly last: Snapshot | undefined;
  readonly colors: FundColors;
  /** The quicker way, over everything else: the bank's own file. */
  readonly file?: ComponentChildren;
  /** The day is before the last statement, and this opens the list it can be added in. */
  readonly onOlder?: ((day: string) => void) | undefined;
  /** The step was refused, so what it waits for is said. */
  readonly refused: boolean;
  readonly change: (patch: Partial<Pick<ManualDraft, "date" | "moneyMoved">>) => void;
  readonly onTick: (isin: string, moved: boolean) => void;
  readonly onBought: (bought: boolean) => void;
  readonly onContinue: () => void;
}): JSX.Element {
  const { draft, path, refused, last } = props;
  const id = useId();
  const question =
    last === undefined ? "Your first statement" : `Did you buy or sell any funds since ${formatDayMonth(last.date)}?`;
  const waiting = refused ? path.waiting : {};
  const held = bySize(path.entries.flatMap((entry) => (entry.kind === "held" ? [entry] : [])));
  const yes = draft.moneyMoved === "yes";
  const picked = held.filter((entry) => entry.moved).length + (yes && draft.bought ? 1 : 0);
  const missing = (part: "answer" | "funds") => ({
    "aria-invalid": waiting[part] === undefined ? undefined : ("true" as const),
    "aria-describedby": waiting[part] === undefined ? undefined : `${id}-${part}`,
  });
  return (
    <form
      class="money-step"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        props.onContinue();
      }}
    >
      {props.file}
      {last !== undefined && <LastStatementCard last={last} held={held} colors={props.colors} />}
      <div class="money-question">
        <header>
          <h3 id={props.headingId} tabIndex={-1}>
            {question}
          </h3>
          <p class="hint">
            {last === undefined
              ? "Choose the day. Then enter each fund you hold: what you have put in and what it is worth."
              : "Switches and payouts count too."}
          </p>
        </header>
        {last !== undefined && (
          <fieldset class="choice" {...missing("answer")}>
            <legend class="visually-hidden">{question}</legend>
            <YesOrNo
              question={question}
              value={draft.moneyMoved}
              onAnswer={(moneyMoved) => {
                props.change({ moneyMoved });
              }}
            />
            <ShowWhen value={waiting.answer}>
              {(words) => (
                <LiveStatus id={`${id}-answer`} class="field-error" urgent>
                  {words}
                </LiveStatus>
              )}
            </ShowWhen>
            <fieldset class="choice manual-which" {...missing("funds")}>
              <legend class="visually-hidden">In which funds?</legend>
              <PickMany
                quiet={draft.moneyMoved === "no"}
                picks={[
                  ...held.map(({ id: key, fund, moved, before }) => ({
                    key,
                    picked: moved,
                    onPick: (next: boolean) => {
                      props.onTick(fund.isin, next);
                    },
                    mark: <FundMark color={props.colors.get(fund.isin)} />,
                    words: <span data-travels={fund.isin}>{fund.name}</span>,
                    figure: <Amount cents={before} />,
                  })),
                  {
                    key: "new",
                    picked: yes && draft.bought,
                    onPick: props.onBought,
                    mark: "+",
                    words: "A fund I did not have before",
                    wide: true,
                  },
                ]}
              />
              <ShowWhen value={waiting.funds}>
                {(words) => (
                  <LiveStatus id={`${id}-funds`} class="field-error" urgent>
                    {words}
                  </LiveStatus>
                )}
              </ShowWhen>
              <ShowWhen value={picked === 1}>
                <p class="hint">For a switch, pick the other fund too.</p>
              </ShowWhen>
              <ShowWhen value={draft.moneyMoved === "no"}>
                <p class="hint">Only the prices changed. You still have the same shares.</p>
              </ShowWhen>
            </fieldset>
          </fieldset>
        )}
        <StatementDate
          value={draft.date}
          onDate={(date) => {
            props.change({ date });
          }}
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
        <Button level="primary" type="submit">
          Continue
        </Button>
      </div>
    </form>
  );
}
