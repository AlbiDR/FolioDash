import type { ComponentChildren, JSX } from "preact";
import { useLayoutEffect, useRef, useState } from "preact/hooks";
import type { LedgerState } from "../../../../../core/portfolio/ledger";
import type { RemoteSave } from "../../../../../applications/import/import-model";
import type { TakenBackStatement } from "../../../../../applications/session/session-model";
import { type IsoDate, formatDateLong } from "../../../../../core/values/iso-date";
import type { Corrections } from "../../../presentation/statement-fix/corrections";
import { FixDialog, FixResult } from "../../../presentation/statement-fix/fix-dialog";
import { FixButton, FixGuide } from "../../../presentation/statement-fix/fix-start";
import { takenOffText } from "../../../presentation/statement-fix/taken-off-text";
import { useFixing } from "../../../presentation/statement-fix/use-fixing";
import { countOf } from "../../../presentation/count-text";
import { SaveOutcome } from "../../../presentation/save-outcome";
import { saveText } from "../../../presentation/save-text";
import { useReportedLock } from "../../../shared/hooks/use-reported-lock";
import { ConfirmAction } from "../../../shared/controls/confirm-action";
import { ShowWhen } from "../../../shared/ui/show-when";
import { LiveStatus } from "../../../shared/controls/live-status";
import { RowLink } from "../../../shared/controls/row-link";
import { StatementRow } from "./statement-row";
import "../styles/saved.css";
import { useChangingRows } from "../steps/changing-rows";
import { useStatementChange } from "../../../presentation/use-statement-change";
import { Button } from "../../../shared/controls/actions/button";
import { Card } from "../../../shared/controls/cards/card";

/** The panel's lock is reported by the list, with its own. */
const NOT_HERE = (): void => undefined;

/** How many of the newest statements the list shows until all are asked for. */
const SHOWN = 6;

/** What the list needs to change a saved statement. Left out where nothing can be changed. */
export interface StatementActions {
  readonly save: RemoteSave;
  readonly workbookId: string;
  readonly takenBack: TakenBackStatement | null;
  readonly disabled: boolean;
  /** Starts the replacement of a statement with the bank file chosen for it. */
  readonly onReplace: Corrections["onNewFile"];
  /** A statement asked for elsewhere on the page, whose panel opens here. */
  readonly asked?: { readonly date: IsoDate; readonly from: HTMLElement } | null;
  readonly onAsked?: () => void;
  /** The app's own figures for a history, which correcting a statement in place shows. */
  readonly overviewOf?: Corrections["overviewOf"] | undefined;
  readonly onRecord: (next: LedgerState) => void;
  readonly onLock?: (locked: boolean) => void;
}

/**
 * The statements already saved to the connected spreadsheet, newest first, so a person can see what is there before
 * adding another, and can edit any of them. It names dates and fund counts only; every figure stays on
 * Month by month.
 */
export function SavedStatements(props: {
  readonly ledger: LedgerState;
  readonly actions?: StatementActions;
}): JSX.Element | null {
  const { ledger, actions } = props;
  const { snapshots } = ledger;
  const [all, setAll] = useState(false);
  if (snapshots.length === 0 && (actions?.takenBack ?? null) === null) return null;
  const shown = (all ? [...snapshots] : snapshots.slice(-SHOWN)).reverse();
  const more = snapshots.length > SHOWN && (
    <Button
      level="quiet"
      aria-expanded={all}
      onClick={() => {
        setAll(!all);
      }}
    >
      {all ? "Show the newest only" : `Show all ${String(snapshots.length)}`}
    </Button>
  );
  const card = {
    title: "Saved statements",
    subtitle: <>{countOf(snapshots.length, "statement")} in your spreadsheet, newest first.</>,
    after: (
      <>
        {more}
        {snapshots.length > 0 && <RowLink href="#months">Month by month</RowLink>}
      </>
    ),
  };
  return actions === undefined ? (
    <SavedCard {...card}>
      <ListedStatements shown={shown} />
    </SavedCard>
  ) : (
    <ChangeableStatements key={actions.workbookId} ledger={ledger} shown={shown} actions={actions} card={card} />
  );
}

interface CardWords {
  readonly title: string;
  readonly subtitle: JSX.Element;
  /** What follows the list: all of them, and the way to Month by month. */
  readonly after: JSX.Element;
}

function SavedCard(
  props: CardWords & { readonly controls?: ComponentChildren; readonly children: ComponentChildren },
): JSX.Element {
  return (
    <Card
      as="section"
      class="saved-statements"
      title={props.title}
      titleId="saved-statements-heading"
      subtitle={props.subtitle}
      controls={props.controls}
    >
      {props.children}
      {props.after}
    </Card>
  );
}

function ListedStatements(props: { readonly shown: LedgerState["snapshots"] }): JSX.Element {
  const list = useRef<HTMLUListElement>(null);
  const rows = useChangingRows(list, props.shown, (snapshot) => snapshot.date);
  return (
    <ul class="saved-statements-list" ref={list}>
      {rows.map(({ item: snapshot, leaving }) => (
        <li key={snapshot.date} inert={leaving}>
          <span>{formatDateLong(snapshot.date)}</span>
          <span class="saved-statements-funds">{countOf(Object.keys(snapshot.holdings).length, "fund")}</span>
        </li>
      ))}
    </ul>
  );
}

function ChangeableStatements(props: {
  readonly ledger: LedgerState;
  readonly shown: LedgerState["snapshots"];
  readonly actions: StatementActions;
  readonly card: CardWords;
}): JSX.Element {
  const { ledger, actions } = props;
  const { takenBack } = actions;
  const [asking, setAsking] = useState(false);
  const { change, saving, locked, checking, answer, checkChange } = useStatementChange({
    ledger,
    save: actions.save,
    workbookId: actions.workbookId,
    onRecord: actions.onRecord,
    // Reported below, together with the panel's: two reports of one lock would each undo the other's.
    onLock: undefined,
  });
  const corrections: Corrections | undefined =
    actions.overviewOf === undefined
      ? undefined
      : {
          ledger,
          save: actions.save,
          workbookId: actions.workbookId,
          takenBack,
          overviewOf: actions.overviewOf,
          onLock: NOT_HERE,
          onNewFile: actions.onReplace,
        };
  const fix = useFixing(corrections, { fallback: ".saved-statements .fix-start", onRecord: actions.onRecord });
  useReportedLock(locked || fix.locked, actions.onLock);
  const disabled = actions.disabled || saving || locked || fix.saving || fix.locked;
  const { asked, onAsked } = actions;
  useLayoutEffect(() => {
    if (asked === undefined || asked === null) return;
    fix.pick(asked.date, asked.from);
    onAsked?.();
  }, [asked]);
  const list = useRef<HTMLUListElement>(null);
  const rows = useChangingRows(list, props.shown, (snapshot) => snapshot.date);
  const [title, text] =
    answer === null
      ? ["", ""]
      : answer.status === "not-recorded" || answer.status === "cannot-tell"
        ? [saveText.statement.checkedTitle[answer.status], saveText.statement.checked(answer)]
        : [saveText.statement.title[answer.status], saveText.statement.text(answer)];
  return (
    <SavedCard
      {...props.card}
      controls={
        corrections !== undefined &&
        ledger.snapshots.length > 0 && (
          <FixButton
            picking={fix.picking}
            disabled={disabled}
            onClick={() => {
              setAsking(false);
              fix.toggle();
            }}
          />
        )
      }
    >
      <FixGuide picking={fix.picking} />
      {corrections !== undefined && (
        <FixResult fix={fix} putBack>
          {takenOffText(fix) ??
            `The statement of ${fix.fixedDate === null ? "" : formatDateLong(fix.fixedDate)} is ${
              fix.deleted === null ? "corrected" : "deleted"
            }.`}
        </FixResult>
      )}
      <div class="saved-statements-latest">
        <ul
          class="saved-statements-list"
          ref={list}
          data-picking={fix.picking ? "" : undefined}
          // A short list moves into tiles; a long one changes at once, so hundreds of rows never animate together.
          data-laid-out={rows.length <= 12 ? "" : undefined}
        >
          {rows.map(({ item: snapshot, leaving }) => (
            <StatementRow
              key={snapshot.date}
              snapshot={snapshot}
              leaving={leaving}
              picking={fix.picking}
              onFix={(from) => {
                fix.pick(snapshot.date, from);
              }}
            />
          ))}
        </ul>
        <ShowWhen value={fix.saved?.canPutBack === true ? null : takenBack}>
          {(gone) => (
            <div class="saved-statements-taken-back">
              <p>
                The statement of {formatDateLong(gone.date)} was {gone.replaced ? "replaced" : "deleted"}.
              </p>
              <ConfirmAction
                asking={asking}
                onAsk={setAsking}
                label="Put it back"
                question={`Put back the statement of ${formatDateLong(gone.date)}?`}
                confirmLabel="Yes, put it back"
                busyLabel="Putting it back…"
                keepLabel="Leave it"
                disabled={disabled}
                look="panel"
                onConfirm={() => change({ kind: "undo" })}
              >
                {gone.replaced && <p>It takes the place of the statement saved instead of it.</p>}
              </ConfirmAction>
            </div>
          )}
        </ShowWhen>
        <LiveStatus as="div" busy={saving}>
          <SaveOutcome
            level={3}
            outcome={answer === null ? null : { answer, title, words: <p>{text}</p> }}
            check={{ onCheck: checkChange, checking }}
          />
        </LiveStatus>
      </div>
      {/* Outside the block above, whose spacing between its parts would pull the panel to the top of the screen. */}
      {corrections !== undefined && <FixDialog corrections={corrections} fix={fix} />}
    </SavedCard>
  );
}
