import type { JSX } from "preact";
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
import { ShowWhen } from "../../../shared/ui/show-when";
import { useChangingRows } from "../steps/changing-rows";
import { FreshCard, HeldCard } from "./fund-cards";
import { dayBeside, type FreshDraft, type HeldDraft, type ManualPath } from "./manual-path";

/** The second step: what each fund is worth, with the money that moved in it right beside its value. */
export function ValuesStep(props: {
  readonly headingId: string;
  readonly path: ManualPath;
  /** The last statement: its day and what the portfolio was worth. */
  readonly last: { readonly date: IsoDate; readonly total: EuroCents } | undefined;
  readonly refused: boolean;
  /** The new fund that was taken out last, while it can still be brought back. */
  readonly removed: FreshDraft | null;
  readonly changeHeld: (isin: string, patch: Partial<HeldDraft>) => void;
  readonly changeFresh: (id: string, patch: Partial<FreshDraft>) => void;
  readonly onSold: (isin: string) => void;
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
  const cards = useChangingRows(funds, entries, (entry) => entry.id);
  const date = path.date ?? todayOnDevice();
  const when = date === todayOnDevice() ? "now" : `on ${dayBeside(date, last?.date)}`;
  const fresh = entries.filter((entry) => entry.kind === "fresh");
  const problems = outcome.ok ? [] : outcome.problems;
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
              : `Copy the values from your bank for ${formatDateLong(date)}. Leave a fund empty if its value is the same.`}
        </p>
      </header>
      <div class="manual-funds" ref={funds}>
        {cards.map(({ item: entry, leaving }) => {
          const shared = {
            reading: path.readings[entry.id] ?? { problems: {}, samePrice: null, result: null, asks: NOT_ASKED },
            refused: props.refused,
            leaving,
            when,
            focusAfterRender,
          };
          if (entry.kind === "held")
            return (
              <HeldCard
                key={entry.id}
                {...shared}
                entry={entry}
                since={last === undefined ? "" : dayBeside(last.date, date)}
                onChange={(patch) => {
                  props.changeHeld(entry.fund.isin, patch);
                }}
                onSold={() => {
                  props.onSold(entry.fund.isin);
                }}
              />
            );
          return (
            <FreshCard
              key={entry.id}
              {...shared}
              entry={entry}
              first={path.first}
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
          );
        })}
      </div>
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
      <ShowWhen value={props.refused && problems}>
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
      <p class="hint">Nothing is saved yet. Reloading the page discards what you typed.</p>
    </form>
  );
}

const NOT_ASKED = { shares: false, cost: false };
