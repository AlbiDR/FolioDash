import type { JSX } from "preact";
import { EarlierMistake } from "../steps/earlier-mistake";
import { useRef } from "preact/hooks";
import { type IsoDate, formatDateLong } from "../../../../../core/values/iso-date";
import type { EuroCents } from "../../../../../core/values/money";
import { countOf } from "../../../presentation/count-text";
import { todayOnDevice } from "../../../presentation/date-field";
import { Amount } from "../../../presentation/privacy/privacy";
import { Button } from "../../../shared/controls/actions/button";
import { IssueList } from "../../../shared/controls/issue-list";
import { LiveStatus } from "../../../shared/controls/live-status";
import { Notice } from "../../../shared/controls/notice";
import { Presence } from "../../../shared/ui/presence";
import { ShowWhen } from "../../../shared/ui/show-when";
import { useChangingRows } from "../steps/changing-rows";
import { FreshCard } from "./fresh-card";
import { HeldCard } from "./held-card";
import { boxesOf, type EntryPart, type EntryReading, type HeldDraft, type HeldEntry } from "./held-fund";
import { dayBeside, type FreshDraft, type FundEntry, type ManualPath } from "./manual-path";
import { ValueRow } from "./value-row";

/** The second step: what each fund is worth, with the money that moved in it right beside its value. */
export function ValuesStep(props: {
  readonly headingId: string;
  readonly path: ManualPath;
  /** The last statement: its day and what the portfolio was worth. */
  readonly last: { readonly date: IsoDate; readonly total: EuroCents } | undefined;
  /** The parts that were on the page when the step was refused. A box that came since is not called wrong unseen. */
  readonly refused: ReadonlySet<string>;
  /** What is typed is kept on this device. */
  readonly kept: boolean;
  /** The new fund that was taken out last, while it can still be brought back. */
  readonly removed: FreshDraft | null;
  readonly changeHeld: (isin: string, patch: Partial<HeldDraft>) => void;
  readonly changeFresh: (id: string, patch: Partial<FreshDraft>) => void;
  /** Said on a fund that nothing had been ticked for. */
  readonly onSoldAll: (isin: string) => void;
  readonly onAdd: () => void;
  readonly onRemove: (id: string) => void;
  readonly onUndo: () => void;
  readonly onBack: () => void;
  readonly onContinue: () => void;
  readonly focusAfterRender: (id: string) => void;
}): JSX.Element {
  const { path, last, focusAfterRender } = props;
  const { entries, unfinished, outcome } = path;
  const funds = useRef<HTMLDivElement>(null);
  const rest = useRef<HTMLDivElement>(null);
  const still = entries.filter((entry): entry is HeldEntry => entry.kind === "held" && !entry.moved);
  const told = entries.filter((entry) => entry.kind === "fresh" || entry.moved);
  const cards = useChangingRows(funds, told, idOf);
  const rows = useChangingRows(rest, still, idOf);
  const date = path.date ?? todayOnDevice();
  const when = date === todayOnDevice() ? "now" : `on ${dayBeside(date, last?.date)}`;
  const fresh = entries.filter((entry) => entry.kind === "fresh");
  const problems = outcome.ok ? [] : outcome.problems;
  const since = last === undefined ? "" : dayBeside(last.date, date);
  const stateOf = (entry: FundEntry, leaving: boolean) => ({
    reading: path.readings[entry.id] ?? UNREAD,
    problem: (part: EntryPart) =>
      props.refused.has(partKey(entry.id, part)) && !leaving ? path.readings[entry.id]?.problems[part] : undefined,
    leaving,
    when,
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
          What is each fund worth{when === "now" ? " now" : ""}?
        </h3>
        <p class="hint">
          {entries.length === 0
            ? "You hold no funds, so there is nothing to enter."
            : path.first
              ? `Copy the figures from your bank for ${formatDateLong(date)}. Enter every fund you hold.`
              : `Copy the values from your bank for ${formatDateLong(date)}.`}
        </p>
      </header>
      <Presence show={told.length > 0}>
        <section class="manual-section" aria-label="Funds you bought or sold">
          {!path.first && (
            <>
              <h4>You bought or sold</h4>
              <EarlierMistake />
            </>
          )}
          <div class="manual-funds" ref={funds}>
            {cards.map(({ item: entry, leaving }) =>
              entry.kind === "held" ? (
                <HeldCard
                  key={entry.id}
                  {...stateOf(entry, leaving)}
                  entry={entry}
                  since={since}
                  onChange={(patch) => {
                    props.changeHeld(entry.fund.isin, patch);
                  }}
                />
              ) : (
                <FreshCard
                  key={entry.id}
                  {...stateOf(entry, leaving)}
                  entry={entry}
                  first={path.first}
                  focusAfterRender={focusAfterRender}
                  onChange={(patch) => {
                    props.changeFresh(entry.id, patch);
                  }}
                  {...(path.first && fresh.length === 1
                    ? {}
                    : {
                        onRemove: () => {
                          props.onRemove(entry.id);
                        },
                      })}
                />
              ),
            )}
          </div>
        </section>
      </Presence>
      <ShowWhen value={props.removed}>
        {(gone) => (
          <Notice
            tone="info"
            action={
              <Button id="undo-removed-fund" onClick={props.onUndo}>
                Undo removal
              </Button>
            }
          >
            <p>{gone.name.trim() || "The fund"} was removed from this entry. Nothing has been saved.</p>
          </Notice>
        )}
      </ShowWhen>
      {(path.first || fresh.length > 0) && <Button onClick={props.onAdd}>Add another fund</Button>}
      <Presence show={still.length > 0}>
        <section class="manual-section" aria-label="Funds with the same shares">
          <header>
            <h4>{told.length > 0 ? "Nothing bought or sold" : "Your funds"}</h4>
            <p class="hint">
              The shares are the same, so only the value is asked. Leave a box empty if the value did not change.
            </p>
          </header>
          <div class="value-rows" ref={rest}>
            {rows.map(({ item: entry, leaving }) => (
              <ValueRow
                key={entry.id}
                {...stateOf(entry, leaving)}
                entry={entry}
                since={since}
                focusAfterRender={focusAfterRender}
                onChange={(patch) => {
                  props.changeHeld(entry.fund.isin, patch);
                }}
                onSoldAll={() => {
                  props.onSoldAll(entry.fund.isin);
                }}
              />
            ))}
          </div>
        </section>
      </Presence>
      <ShowWhen value={props.refused.size > 0 && problems}>
        {(items) => (
          <Notice tone="error" level={4} title="This cannot be recorded yet">
            <IssueList items={items} />
          </Notice>
        )}
      </ShowWhen>
      <LiveStatus as="div" class="manual-total" data-complete={path.total !== null} quietAtFirst>
        <span>
          <b>Your portfolio</b>
          <small>
            {unfinished.length > 0 ? (
              unfinished.join(", ")
            ) : last === undefined ? (
              countOf(entries.length, "fund")
            ) : (
              <>
                <Amount cents={last.total} /> on {dayBeside(last.date, date)}
              </>
            )}
          </small>
        </span>
        <strong>
          {path.total === null ? `${countOf(unfinished.length, "fund")} to finish` : <Amount cents={path.total} />}
        </strong>
      </LiveStatus>
      <div class="step-actions">
        <Button level="primary" type="submit">
          Check before saving
        </Button>
        <Button onClick={props.onBack}>Back</Button>
      </div>
      <p class="hint">
        Nothing is saved yet.{" "}
        {props.kept ? "What you typed is kept if you leave this page." : "Reloading the page discards what you typed."}
      </p>
    </form>
  );
}

const partKey = (id: string, part: string): string => `${id} ${part}`;

/** Every part a person can see now, whether or not something is wrong with it: those are the ones a refusal speaks of. */
export function seenParts(entries: readonly FundEntry[]): ReadonlySet<string> {
  return new Set(
    entries.flatMap((entry) => {
      if (entry.kind === "fresh")
        return (["name", "isin", "paid", "amount", "shares", "cost"] as const).map((part) => partKey(entry.id, part));
      const boxes = boxesOf(entry);
      const parts: readonly (EntryPart | false)[] = [
        entry.moved && "happened",
        boxes.added && "added",
        boxes.takenOut && "takenOut",
        boxes.amount && "amount",
        boxes.shares && "shares",
        boxes.shares && "cost",
      ];
      return parts.flatMap((part) => (part === false ? [] : [partKey(entry.id, part)]));
    }),
  );
}
const idOf = (entry: FundEntry): string => entry.id;
/** What stands on a fund that was taken out and is still fading. */
const UNREAD: EntryReading = {
  problems: {},
  result: null,
  position: { shares: null, cost: null },
  average: null,
  doubt: null,
};
