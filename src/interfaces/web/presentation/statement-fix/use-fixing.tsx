import { useRef, useState } from "preact/hooks";
import type { LedgerState } from "../../../../core/portfolio/ledger";
import type { FundChange, StatementCorrection } from "../../../../core/statements/statement-change";
import type { IsoDate } from "../../../../core/values/iso-date";
import { SaveOutcome } from "../save-outcome";
import { saveText } from "../save-text";
import { useStatementChange } from "../use-statement-change";
import type { Corrections } from "./corrections";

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
  const [open, setOpen] = useState(false);
  const [fixed, setFixed] = useState<IsoDate | null>(null);
  const sent = useRef<{ readonly of: IsoDate; readonly to: IsoDate } | null>(null);
  const row = useRef<HTMLElement | null>(null);
  const { change, clear, saving, locked, checking, answer, checkChange } = useStatementChange({
    ledger: corrections?.ledger ?? { revision: "", funds: [], snapshots: [] },
    save: corrections?.save ?? NOTHING_TO_SAVE,
    workbookId: corrections?.workbookId,
    onRecord: (next) => {
      place.onRecord?.(next);
      const moved = sent.current;
      // Figures are marked from the earlier of the two dates, so a statement moved back is marked too.
      setFixed(moved === null ? null : moved.to < moved.of ? moved.to : moved.of);
      if (moved !== null && moved.to !== moved.of) place.onMoved?.(moved.of, moved.to);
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
    open,
    saving,
    locked,
    changedFrom: fixed,
    /** The date the corrected statement carries now. */
    fixedDate: fixed === null ? null : (sent.current?.to ?? fixed),
    saved:
      fixed === null
        ? null
        : {
            title: "Fixed and saved",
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
    pick: (picked: IsoDate, from: HTMLElement | null): void => {
      clear();
      row.current = from;
      setDate(picked);
      setOpen(true);
    },
    close: (): void => {
      setOpen(false);
    },
    closed: (): void => {
      setOpen(false);
      setDate(null);
    },
    /** Focus goes back to the row, or to the card's button once the rows are only read again. */
    opener: (): HTMLElement | null =>
      row.current?.isConnected === true ? row.current : document.querySelector<HTMLElement>(place.fallback),
    save: (funds: readonly StatementCorrection[], to: IsoDate, changes: readonly FundChange[]): void => {
      if (date === null) return;
      sent.current = { of: date, to };
      setFixed(null);
      void change({
        kind: "amend",
        of: date,
        funds,
        ...(changes.length === 0 ? {} : { changes }),
        ...(to === date ? {} : { date: to }),
      });
    },
    putBack: (): void => {
      sent.current = null;
      void change({ kind: "undo" });
    },
  };
}

/** Where nothing can be changed, nothing is ever sent: the button that would is not drawn. */
const NOTHING_TO_SAVE: Corrections["save"] = {
  newCommandId: () => "",
} as unknown as Corrections["save"];
