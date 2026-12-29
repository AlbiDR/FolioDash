import type { ComponentChildren, JSX } from "preact";
import { useRef, useState } from "preact/hooks";
import type { LedgerState } from "../../../../../core/portfolio/ledger";
import type { RemoteSave } from "../../../../../applications/import/import-model";
import type { TakenBackStatement } from "../../../../../applications/session/session-model";
import { type IsoDate, formatDateLong } from "../../../../../core/values/iso-date";
import type { Corrections } from "../../../presentation/statement-fix/corrections";
import { FixDialog, FixResult } from "../../../presentation/statement-fix/fix-dialog";
import { FixButton, FixGuide } from "../../../presentation/statement-fix/fix-start";
import { useFixing } from "../../../presentation/statement-fix/use-fixing";
import { countOf } from "../../../presentation/count-text";
import { SaveOutcome } from "../../../presentation/save-outcome";
import { saveText } from "../../../presentation/save-text";
import { ConfirmAction } from "../../../shared/controls/confirm-action";
import { LiveStatus } from "../../../shared/controls/live-status";
import { RowLink } from "../../../shared/controls/row-link";
import { StatementRow } from "./statement-row";
import "../styles/saved.css";
import { useChangingRows } from "../steps/changing-rows";
import { useStatementChange } from "../../../presentation/use-statement-change";
import { Button } from "../../../shared/controls/actions/button";
import { Card } from "../../../shared/controls/cards/card";

/** How many of the newest statements the list shows until all are asked for. */
const SHOWN = 6;

/** What the list needs to change a saved statement. Left out where nothing can be changed. */
export interface StatementActions {
  readonly save: RemoteSave;
  readonly workbookId: string;
  readonly takenBack: TakenBackStatement | null;
  readonly disabled: boolean;
  readonly onReplace: (of: IsoDate) => void;
  /** The app's own figures for a history, which correcting a statement in place shows. */
  readonly overviewOf?: Corrections["overviewOf"] | undefined;
  readonly onRecord: (next: LedgerState) => void;
  readonly onLock?: (locked: boolean) => void;
}

/**
 * The statements already saved to the connected spreadsheet, newest first, so a person can see what is there before
 * adding another, and can replace or delete any of them. It names dates and fund counts only; every figure stays on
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
  const [asking, setAsking] = useState<IsoDate | "undo" | null>(null);
  const { change, saving, locked, checking, answer, checkChange } = useStatementChange({
    ledger,
    save: actions.save,
    workbookId: actions.workbookId,
    onRecord: actions.onRecord,
    onLock: actions.onLock,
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
          onLock: (held) => actions.onLock?.(held),
        };
  const fix = useFixing(corrections, { fallback: ".saved-statements .fix-start", onRecord: actions.onRecord });
  const disabled = actions.disabled || saving || locked || fix.saving || fix.locked;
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
              setAsking(null);
              fix.toggle();
            }}
          />
        )
      }
    >
      <FixGuide picking={fix.picking} />
      {corrections !== undefined && (
        <FixResult fix={fix} putBack>
          The statement of {fix.changedFrom === null ? "" : formatDateLong(fix.changedFrom)} is corrected.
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
              ledger={ledger}
              snapshot={snapshot}
              leaving={leaving}
              asking={asking === snapshot.date}
              disabled={disabled}
              onAsk={(open) => {
                setAsking(open ? snapshot.date : null);
              }}
              picking={fix.picking}
              onFix={(from) => {
                fix.pick(snapshot.date, from);
              }}
              onReplace={() => {
                actions.onReplace(snapshot.date);
              }}
              onDelete={() => change({ kind: "remove", of: snapshot.date })}
            />
          ))}
        </ul>
        {takenBack !== null && !(fix.saved?.canPutBack ?? false) && (
          <div class="saved-statements-taken-back">
            <p>
              The statement of {formatDateLong(takenBack.date)} was {takenBack.replaced ? "replaced" : "deleted"}.
            </p>
            <ConfirmAction
              asking={asking === "undo"}
              onAsk={(open) => {
                setAsking(open ? "undo" : null);
              }}
              label="Put it back"
              question={`Put back the statement of ${formatDateLong(takenBack.date)}?`}
              confirmLabel="Yes, put it back"
              busyLabel="Putting it back…"
              keepLabel="Leave it"
              disabled={disabled}
              look="panel"
              onConfirm={() => change({ kind: "undo" })}
            >
              {takenBack.replaced && <p>It takes the place of the statement saved instead of it.</p>}
            </ConfirmAction>
          </div>
        )}
        {corrections !== undefined && <FixDialog corrections={corrections} fix={fix} />}
        <LiveStatus as="div" busy={saving}>
          <SaveOutcome
            level={3}
            outcome={answer === null ? null : { answer, title, words: <p>{text}</p> }}
            check={{ onCheck: checkChange, checking }}
          />
        </LiveStatus>
      </div>
    </SavedCard>
  );
}
