import { useRef, useState } from "preact/hooks";
import type { LedgerState } from "../../../../core/portfolio/ledger";
import type { FundChange, StatementCorrection } from "../../../../core/statements/statement-change";
import type { IsoDate } from "../../../../core/values/iso-date";
import { SaveOutcome } from "../save-outcome";
import { saveText } from "../save-text";
import { useStatementChange } from "../use-statement-change";
import type { Corrections } from "./corrections";

/** What the open panel is about: the statement's fields, the question before deleting it, or a file chosen for it. */
export type FixStep =
  { readonly name: "fields" | "ask" } | { readonly name: "file"; readonly files: readonly [File, ...File[]] };

/** A fund a change took off its statement, and whether no other statement listed it. */
interface TakenOffFund {
  readonly name: string;
  readonly gone: boolean;
}

const FIELDS: FixStep = { name: "fields" };

/**
 * The picking, the panel and the save of one correction, and the word on how it went.
 *
 * @catalogue Messages and status
 * @instead a screen's own saving of a corrected statement
 */
export function useFixing(
  corrections: Corrections | undefined,
  place: {
    /** Where focus returns once what opened the panel is gone. */
    readonly fallback: string;
    readonly onRecord?: ((next: LedgerState) => void) | undefined;
    /** A statement now carries another date, so whatever was chosen by the old one can follow. */
    readonly onMoved?: ((from: IsoDate, to: IsoDate) => void) | undefined;
  },
) {
  const [picking, setPicking] = useState(false);
  const [date, setDate] = useState<IsoDate | null>(null);
  const [fund, setFund] = useState<string | undefined>(undefined);
  const [open, setOpen] = useState(false);
  const [fixed, setFixed] = useState<IsoDate | null>(null);
  /** What the latest change was, kept until it is recorded as put back: a refused or unknown put-back changes nothing. */
  const sent = useRef<{
    readonly of: IsoDate;
    readonly to: IsoDate;
    readonly gone: boolean;
    readonly funds: number;
    readonly takenOff: readonly TakenOffFund[];
  } | null>(null);
  const undoing = useRef(false);
  const [step, setStep] = useState<FixStep>(FIELDS);
  /** The change is recorded and the panel is leaving, so it keeps showing what it showed. */
  const done = useRef(false);
  const row = useRef<HTMLElement | null>(null);
  const { change, clear, saving, locked, checking, answer, checkChange } = useStatementChange({
    ledger: corrections?.ledger ?? { revision: "", funds: [], snapshots: [] },
    save: corrections?.save ?? NOTHING_TO_SAVE,
    workbookId: corrections?.workbookId,
    onRecord: (next) => {
      place.onRecord?.(next);
      done.current = true;
      const moved = sent.current;
      if (undoing.current) {
        undoing.current = false;
        sent.current = null;
        setFixed(null);
        if (moved !== null && moved.to !== moved.of) place.onMoved?.(moved.to, moved.of);
      } else {
        // Figures are marked from the earlier of the two dates, so a statement moved back is marked too.
        setFixed(moved === null ? null : moved.to < moved.of ? moved.to : moved.of);
        if (moved !== null && moved.to !== moved.of) place.onMoved?.(moved.of, moved.to);
      }
      setPicking(false);
      setOpen(false);
    },
    onLock: corrections?.onLock,
  });
  const [title, text] =
    answer === null
      ? ["", ""]
      : answer.status === "not-recorded" || answer.status === "cannot-tell"
        ? [saveText.statement.checkedTitle[answer.status], saveText.statement.checked(answer)]
        : [saveText.statement.title[answer.status], saveText.statement.text(answer)];
  const messages = answer !== null && answer.status === "rejected" ? answer.messages : [];
  const takenBack = corrections?.takenBack ?? null;
  const settle = (): void => {
    setFixed(null);
    clear();
  };

  return {
    picking,
    date,
    /** The fund the panel starts on, where one was picked rather than a statement. */
    fund,
    open,
    saving,
    locked,
    step,
    /** Says what the panel asks about: its fields, the statement's deletion, or a chosen file. */
    show: (next: FixStep): void => {
      if (!done.current) setStep(next);
    },
    /** The statement the latest change deleted. */
    deleted: fixed !== null && sent.current?.gone === true ? sent.current.of : null,
    /** How many funds the deleted statement held. */
    deletedFunds: sent.current?.funds ?? 0,
    /** The funds the latest change took off its statement. */
    takenOff: fixed === null ? [] : (sent.current?.takenOff ?? []),
    changedFrom: fixed,
    /** The date the corrected statement carries now. */
    fixedDate: fixed === null ? null : (sent.current?.to ?? fixed),
    saved:
      fixed === null
        ? null
        : {
            title: "Saved",
            canPutBack: takenBack !== null && takenBack.date === sent.current?.of,
          },
    outcome: (
      <SaveOutcome
        level={3}
        outcome={
          answer === null
            ? null
            : {
                answer,
                title,
                words: (
                  <>
                    <p>{text}</p>
                    {messages.map((message) => (
                      <p key={message}>{message}</p>
                    ))}
                  </>
                ),
              }
        }
        check={{ onCheck: checkChange, checking }}
      />
    ),
    settle,
    toggle: (): void => {
      settle();
      setPicking(!picking);
    },
    /** `from` is left out where what opened the panel stays on the page: the fallback then finds it. */
    pick: (picked: IsoDate, from: HTMLElement | null, on?: string): void => {
      clear();
      row.current = from;
      done.current = false;
      setStep(FIELDS);
      setDate(picked);
      setFund(on);
      setOpen(true);
    },
    close: (): void => {
      setOpen(false);
    },
    closed: (): void => {
      setOpen(false);
      setDate(null);
      if (done.current) keepFocus(place.fallback);
    },
    /** Focus goes back to the row, or to the card's button once the rows are only read again. */
    opener: (): HTMLElement | null =>
      row.current?.isConnected === true ? row.current : document.querySelector<HTMLElement>(place.fallback),
    save: (funds: readonly StatementCorrection[], to: IsoDate, changes: readonly FundChange[]): void => {
      if (date === null) return;
      const { funds: known = [], snapshots = [] } = corrections?.ledger ?? {};
      sent.current = {
        of: date,
        to,
        gone: false,
        funds: funds.length,
        takenOff: changes.flatMap((change) =>
          change.kind === "remove"
            ? {
                name: known.find((fund) => fund.isin === change.isin)?.name ?? change.isin,
                gone: snapshots.every((each) => each.date === date || !(change.isin in each.holdings)),
              }
            : [],
        ),
      };
      undoing.current = false;
      setFixed(null);
      void change({
        kind: "amend",
        of: date,
        funds,
        ...(changes.length === 0 ? {} : { changes }),
        ...(to === date ? {} : { date: to }),
      });
    },
    remove: (): Promise<void> => {
      if (date === null) return Promise.resolve();
      const held = corrections?.ledger.snapshots.find((each) => each.date === date)?.holdings ?? {};
      sent.current = { of: date, to: date, gone: true, funds: Object.keys(held).length, takenOff: [] };
      undoing.current = false;
      setFixed(null);
      return change({ kind: "remove", of: date });
    },
    putBack: (): void => {
      undoing.current = true;
      void change({ kind: "undo" });
    },
  };
}

/**
 * After a change, what opened the panel can be gone: a deleted row, or the word that a statement was saved. Focus then
 * goes to the card's button, or to the way back where the card has none left, and the page shows it with the answer.
 */
function keepFocus(fallback: string): void {
  const at = document.activeElement;
  if (at !== null && at !== document.body && at.closest("[inert], #fix-statement") === null) return;
  const target =
    document.querySelector<HTMLElement>(fallback) ?? document.querySelector<HTMLElement>(".fix-saved button");
  if (target === null) return;
  target.focus({ preventScroll: true });
  const { top, bottom } = target.getBoundingClientRect();
  if (top < 0 || bottom > window.innerHeight * 0.7) target.scrollIntoView({ block: "center", behavior: "instant" });
}

/** Where nothing can be changed, nothing is ever sent: the button that would is not drawn. */
const NOTHING_TO_SAVE: Corrections["save"] = {
  newCommandId: () => "",
} as unknown as Corrections["save"];
