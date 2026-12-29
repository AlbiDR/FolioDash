import type { ComponentChildren, JSX } from "preact";
import { useId, useMemo, useRef, useState } from "preact/hooks";
import type { StatementUnits } from "../../../../../core/portfolio/share-price";
import type { LedgerState } from "../../../../../core/portfolio/ledger";
import { formatDateLong } from "../../../../../core/values/iso-date";
import { countOf, titleCountOf } from "../../../presentation/count-text";
import { Button } from "../../../shared/controls/actions/button";
import { IssueList } from "../../../shared/controls/issue-list";
import { LiveStatus } from "../../../shared/controls/live-status";
import { YesOrNo } from "../../../shared/controls/choices/yes-or-no";
import { useFocusAfterRender } from "../../../shared/hooks/use-focus-after-render";
import { Presence } from "../../../shared/ui/presence";
import { ShowWhen } from "../../../shared/ui/show-when";
import type { Answer } from "../cash-answers";
import { FundQuestion } from "../cash-fund-question";
import { LeftOutQuestion } from "../steps/left-out-question";
import { TWO_FUNDS } from "../steps/same-fund";
import { SameFundQuestion } from "../steps/same-fund-question";
import { betweenDates } from "./between-dates";
import { unusable } from "./found-money";
import { ChangingList } from "../steps/changing-rows";
import { MoneyAmount } from "./money-amount";
import { type MoneyDraft, type MoneyEntry } from "./money-draft";
import { type FundMoney, type FundPlace, type StatementMoney, type UncountedStretch, planMoney } from "./money-plan";
import { MovedElsewhere } from "./moved-elsewhere";
import { ShareWords } from "./share-words";
import "../styles/review.css";
import "../styles/money.css";

function Part(props: { readonly title: string; readonly lead?: string; readonly children: ComponentChildren }) {
  const id = useId();
  return (
    <section class="money-part" aria-labelledby={id}>
      <div>
        <h4 id={id}>{props.title}</h4>
        {props.lead !== undefined && <p class="money-lead">{props.lead}</p>}
      </div>
      {props.children}
    </section>
  );
}

/** What is missing at a question that was left out, said where it is asked. */
function Missing(props: { readonly id: string; readonly show: boolean; readonly children: string }): JSX.Element {
  return (
    <ShowWhen value={props.show}>
      <LiveStatus id={props.id} class="field-error" urgent>
        {props.children}
      </LiveStatus>
    </ShowWhen>
  );
}

/** The first question that is marked as missing, in the order of the page. */
const FIRST_MISSING =
  ":is(input, select)[aria-invalid='true'], fieldset[aria-invalid='true'] :is(input, button[tabindex='0']), [data-invalid='true'] :is(input, select, button[tabindex='0'])";
const LEAVE_OUT = "leave-out";
const NOTHING_ELSE = "nothing-else";

/** What the start says of itself: that it was worked out, or for how many funds it cannot be. */
function startLead(funds: readonly FundMoney[]): string {
  const unknown = funds.filter(({ found }) => found.paid === null).length;
  if (unknown === 0)
    return "Worked out from the shares and the average cost in your file. Correct it if you paid fees.";
  const which = unknown === funds.length ? "" : ` for ${unknown === 1 ? "one fund" : countOf(unknown, "fund")}`;
  return `The average cost is not known${which}, so FolioDash cannot work this out. Enter everything you paid in, minus anything you took out.`;
}

/** What stands behind "nothing moved": the statements whose share counts are the same. */
function quietLead(quiet: number, alone: boolean): string {
  if (quiet === 0) return "The share counts show no other change.";
  if (alone)
    return quiet === 1 ? "The share counts did not change." : "The share counts are the same in every statement.";
  return `The share counts are the same in the other ${quiet === 1 ? "statement" : countOf(quiet, "statement")}.`;
}

/**
 * The money of a whole history on one page (FD-040): what the files show, filled in to confirm, and only what they cannot
 * say asked. Nothing is taken as an answer until the person continues, and nothing is saved here.
 */
export function MoneyPage(props: {
  readonly ledger: LedgerState;
  /** The shares of the statements already saved. */
  readonly saved: readonly StatementUnits[];
  readonly entries: readonly MoneyEntry[];
  readonly draft: MoneyDraft;
  /** Takes a change and not a result, so two answers given in one moment are both kept. */
  readonly onDraft: (change: (draft: MoneyDraft) => MoneyDraft) => void;
  /** A fund typed without its ISIN is the one the bank lists under this ISIN. */
  readonly onTypedIsin?: ((fund: string, isin: string) => void) | undefined;
  /** The way back to the list, beside the way on. */
  readonly back: JSX.Element;
  /** Every statement with its decisions, in date order, saved ones that follow included. Answers what stops them. */
  readonly onContinue: (statements: readonly StatementMoney[]) => readonly string[];
}): JSX.Element {
  const { ledger, saved, entries, draft, onDraft } = props;
  const prefix = useId();
  const help = `${prefix}-help`;
  const page = useRef<HTMLDivElement>(null);
  const focusAfterRender = useFocusAfterRender();
  /** "Yes" to the last question: it stays open until one more movement is added, then it is asked of the rest. */
  const [movedMore, setMovedMore] = useState(false);
  const [problems, setProblems] = useState<readonly string[]>([]);
  /** What was on the page when it was refused. A question that comes later is not marked before it was seen. */
  const [refused, setRefused] = useState<ReadonlySet<string>>(new Set());
  const plan = useMemo(() => planMoney(ledger, saved, entries, draft), [ledger, saved, entries, draft]);

  function change(next: (current: MoneyDraft) => Partial<MoneyDraft>): void {
    setProblems([]);
    onDraft((current) => ({ ...current, ...next(current) }));
  }
  function answer(key: string, patch: Partial<Answer>): void {
    change(({ answers }) => ({ answers: { ...answers, [key]: { ...answers[key], ...patch } } }));
  }
  function add(key: string): void {
    setMovedMore(false);
    change(({ elsewhere }) => ({ elsewhere: [...elsewhere, key] }));
    focusAfterRender(() => page.current?.querySelector<HTMLElement>(`[data-fund="${CSS.escape(key)}"] input`) ?? null);
  }
  function remove(key: string): void {
    change(({ elsewhere, answers }) => ({
      elsewhere: elsewhere.filter((item) => item !== key),
      answers: Object.fromEntries(Object.entries(answers).filter(([item]) => item !== key)),
    }));
  }

  function goOn(): void {
    if (plan.missing === 0) {
      setProblems(props.onContinue(plan.statements));
      return;
    }
    setRefused(
      new Set([
        LEAVE_OUT,
        NOTHING_ELSE,
        ...plan.same.map((fund) => fund.isin),
        ...plan.stretches.map((item) => item.key),
        ...plan.statements.flatMap(({ funds }) => funds.map((fund) => fund.key)),
      ]),
    );
    focusAfterRender(() => page.current?.querySelector<HTMLElement>(FIRST_MISSING));
  }

  const asked = (place: FundPlace): readonly StatementMoney[] =>
    plan.statements.flatMap((statement) => {
      const funds = statement.funds.filter((fund) => fund.place === place);
      return funds.length === 0 ? [] : [{ ...statement, funds }];
    });
  const inside = (statements: readonly StatementMoney[], from: string, to: string) =>
    statements.filter(({ entry }) => entry.date > from && entry.date <= to);

  const card = (fund: FundMoney): JSX.Element => (
    <div key={fund.key} class="money-card" data-fund={fund.key}>
      <FundQuestion
        row={fund.row}
        listedAs={fund.listedAs}
        answer={fund.answer}
        error={fund.error}
        showMoney={fund.both}
        attempted={refused.has(fund.key) || [fund.answer.moneyIn, fund.answer.moneyOut].some(unusable)}
        locked={false}
        prefix={`${prefix}-${fund.key.split("|")[0] ?? ""}`}
        found={fund.found}
        before={fund.before}
        help={help}
        update={(_, patch) => {
          answer(fund.key, patch);
        }}
      />
      {fund.elsewhere && (
        <Button
          level="quiet"
          onClick={() => {
            remove(fund.key);
          }}
        >
          Remove this movement
        </Button>
      )}
    </div>
  );
  const asking = (fund: FundMoney): JSX.Element =>
    fund.single ? (
      <MoneyAmount key={fund.key} fund={fund} refused={refused.has(fund.key)} onAnswer={answer} />
    ) : (
      card(fund)
    );
  const list = (statements: readonly StatementMoney[], dated = true): JSX.Element[] =>
    statements.map(({ entry, since, funds }) => (
      <div key={entry.id} class="money-between">
        {dated && since !== null && <p class="money-lead">{betweenDates(since, entry.date)}.</p>}
        <div class="money-funds">{funds.map(asking)}</div>
      </div>
    ));

  /** Said once, in the first part that asks for both amounts of a fund. */
  const explained = (["change", "stretch", "elsewhere", "saved"] as const).find((place) =>
    plan.statements.some(({ funds }) => funds.some((fund) => fund.both && fund.place === place)),
  );
  const explain = (place: FundPlace): JSX.Element | null =>
    explained === place ? (
      <p id={help} class="hint">
        <strong>You paid</strong> is what a purchase cost you, and money switched into a fund.{" "}
        <strong>You received</strong> is the whole amount paid out by sales, withdrawals, cash distributions and
        switches out, not just the profit.
      </p>
    ) : null;

  const start = asked("start");
  const changes = asked("change");
  const elsewhere = asked("elsewhere");
  const stretch = asked("stretch");
  const changed = changes.reduce((sum, { funds }) => sum + funds.length, 0);
  const without = plan.stretches.reduce((sum, item) => sum + item.without, 0);
  const alone = asked("saved").length === 0 && changed === 0 && plan.stretches.length === 0 && elsewhere.length === 0;
  const unanswered = (item: UncountedStretch): boolean => refused.has(item.key) && item.answer === "";
  const nothingElse = draft.nothingElse === plan.days;
  const unsaid = refused.has(NOTHING_ELSE) && !nothingElse;
  const lastQuestion = alone ? "Did you buy or sell any funds?" : "Did you buy or sell anything else?";
  const uncrossed = plan.crossed.length === 0;
  const stopped = [...plan.crossed.map(({ date, issue }) => `${formatDateLong(date)}: ${issue.message}`), ...problems];

  return (
    <div class="money-page" ref={page}>
      {plan.unknown.length > 0 && (
        <LeftOutQuestion
          categories={plan.unknown}
          checked={draft.leaveOut === plan.leftOut}
          onCheck={(leaveOut) => {
            change(() => ({ leaveOut: leaveOut ? plan.leftOut : "" }));
          }}
          refused={refused.has(LEAVE_OUT)}
          locked={false}
        />
      )}
      {plan.same.map((fund) => (
        <SameFundQuestion
          key={fund.isin}
          fund={fund}
          refused={refused.has(fund.isin)}
          locked={false}
          onAnswer={(said) => {
            if (fund.typed === true && said !== TWO_FUNDS) props.onTypedIsin?.(fund.isin, said);
            else change(({ same }) => ({ same: { ...same, [fund.isin]: said } }));
          }}
        />
      ))}
      <Presence show={!plan.sameWaits}>
        <div class="money-parts">
          {start.map(({ entry, funds }) => (
            <Part key="start" title={`What you had put in by ${formatDateLong(entry.date)}`} lead={startLead(funds)}>
              {list(start, false)}
            </Part>
          ))}
          <ShowWhen value={changed > 0}>
            {() => (
              <Part title={`${titleCountOf(changed, "change")} found`}>
                {explain("change")}
                {list(changes)}
              </Part>
            )}
          </ShowWhen>
          <ShowWhen value={plan.stretches}>
            {(stretches) => (
              <Part
                title={
                  without === 0
                    ? "No share counts to compare with"
                    : `${titleCountOf(without, "statement")} without share counts`
                }
                lead="FolioDash cannot tell whether you bought or sold here, so it asks."
              >
                {stretches.map((item) => (
                  <div key={item.key} class="money-stretch">
                    <fieldset
                      class="choice"
                      aria-invalid={unanswered(item) ? "true" : undefined}
                      aria-describedby={unanswered(item) ? `${prefix}-${item.key}` : undefined}
                    >
                      <legend>
                        Did you buy or sell any funds {betweenDates(item.from, item.to).replace("Between", "between")}?
                      </legend>
                      <p class="hint">Switches and payouts count too.</p>
                      <YesOrNo
                        question={`Did you buy or sell any funds ${betweenDates(item.from, item.to).replace("Between", "between")}?`}
                        value={item.answer}
                        onAnswer={(said) => {
                          const { from, to } = item;
                          change(({ moved }) => ({
                            moved: {
                              ...moved,
                              [item.key]: { said, from, to },
                            },
                          }));
                        }}
                      />
                      <Missing id={`${prefix}-${item.key}`} show={unanswered(item)}>
                        Choose an answer to continue.
                      </Missing>
                    </fieldset>
                    {item.seen.map((seen) => (
                      <div key={seen.key} class="money-seen">
                        <p class="money-amount-name">{seen.name}</p>
                        <ShareWords found={{ move: seen.move, paid: null, shares: null, cost: null }} />
                      </div>
                    ))}
                    <ShowWhen value={inside(stretch, item.from, item.to)}>
                      {(statements) => (
                        <div class="money-between">
                          {explain("stretch")}
                          {list(statements)}
                        </div>
                      )}
                    </ShowWhen>
                  </div>
                ))}
              </Part>
            )}
          </ShowWhen>
          <ShowWhen value={elsewhere}>
            {(statements) => (
              <Part title="What else you bought or sold">
                {explain("elsewhere")}
                <ChangingList items={statements} keyOf={({ entry }) => entry.id} class="money-between">
                  {({ entry, since, funds }) => (
                    <div class="money-between">
                      {since !== null && <p class="money-lead">{betweenDates(since, entry.date)}.</p>}
                      <ChangingList items={funds} keyOf={(fund) => fund.key} class="money-funds">
                        {asking}
                      </ChangingList>
                    </div>
                  )}
                </ChangingList>
              </Part>
            )}
          </ShowWhen>
          <ShowWhen value={asked("saved")}>
            {(statements) => (
              <ChangingList items={statements} keyOf={({ entry }) => entry.id} class="money-parts">
                {({ entry, since, funds }) => (
                  <Part
                    title={`${formatDateLong(entry.date)}, already saved`}
                    lead={`Its values stay as they are. What you paid and received now counts ${since === null ? "from the start" : `from ${formatDateLong(since)}`}, so check what is left of it.`}
                  >
                    {explain("saved")}
                    <ChangingList items={funds} keyOf={(fund) => fund.key} class="money-funds">
                      {card}
                    </ChangingList>
                  </Part>
                )}
              </ChangingList>
            )}
          </ShowWhen>
          {plan.needsNothingElse && (
            <Part
              title={alone ? "Nothing seems to have moved" : "Everywhere else, nothing seems to have moved"}
              lead={quietLead(plan.quiet, alone)}
            >
              <fieldset
                class="choice"
                aria-invalid={unsaid ? "true" : undefined}
                aria-describedby={unsaid ? `${prefix}-nothing` : undefined}
              >
                <legend>{lastQuestion}</legend>
                <p class="hint">Switches and payouts count too.</p>
                <YesOrNo
                  question={lastQuestion}
                  value={nothingElse ? "no" : movedMore ? "yes" : ""}
                  onAnswer={(said) => {
                    setMovedMore(said === "yes");
                    change(() => ({ nothingElse: said === "no" ? plan.days : "" }));
                  }}
                />
                <Missing id={`${prefix}-nothing`} show={unsaid}>
                  {movedMore ? "Add what you bought or sold, or choose No." : "Choose an answer to continue."}
                </Missing>
              </fieldset>
              <Presence show={movedMore && !nothingElse}>
                <MovedElsewhere statements={plan.statements.filter((statement) => !statement.saved)} onAdd={add} />
              </Presence>
            </Part>
          )}
        </div>
      </Presence>
      <ShowWhen value={stopped}>
        {(messages) => (
          <LiveStatus as="div" class="review-problem" urgent>
            <h4>This cannot be recorded yet</h4>
            <IssueList items={messages} />
          </LiveStatus>
        )}
      </ShowWhen>
      <div class="money-foot">
        <LiveStatus class="rail-status" quietAtFirst>
          {plan.sameWaits
            ? "First say whether the funds are the same."
            : plan.missing > 0
              ? `${countOf(plan.missing, "answer is", "answers are")} still missing.`
              : "Everything is answered."}
        </LiveStatus>
        <div class="step-actions">
          <Button
            level="primary"
            // Only what no answer can settle holds the button. Anything missing is shown at its place instead.
            disabled={!uncrossed}
            onClick={goOn}
          >
            Continue
          </Button>
          {props.back}
        </div>
        <p class="hint">Nothing is saved yet. Your answers are kept if you go back.</p>
      </div>
    </div>
  );
}
