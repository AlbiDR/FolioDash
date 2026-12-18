import { useLayoutEffect, useRef } from "preact/hooks";
import type { CheckResult, RemoteSave } from "../../../applications/import/import-model";
import { isUncertainSave } from "../../../applications/session/uncertain-save";
import { usePendingAction } from "../shared/hooks/use-pending-action";

/**
 * One save as it was sent: its command, and the spreadsheet that was connected at that moment. A screen records both
 * when it sends and keeps them together, because the same command looked up in another spreadsheet is never found, and
 * "not found" reads as "nothing was saved".
 */
export interface SentSave {
  readonly commandId: string;
  /** `undefined` when no spreadsheet was connected. Such a save cannot be looked up, so its check never settles it. */
  readonly workbookId: string | undefined;
}

export interface SaveCheck {
  /** From the press to the answer. Give it to `CheckSaveButton`. */
  readonly checking: boolean;
  /**
   * Looks the save up and hands the answer to `onAnswer`. `notChecked` is the screen's own sentence for a check that
   * could not be made; it comes back as the message of `cannot-tell`.
   */
  readonly check: (notChecked: string, onAnswer: (answer: CheckResult) => void) => Promise<void>;
}

/**
 * Asks the person's spreadsheet whether an uncertain save arrived, without writing. It is given the check and nothing
 * else of the save port, so it cannot send.
 *
 * Whatever goes wrong leaves the save uncertain, never "not recorded": a check that throws, a save with no spreadsheet
 * to look in, and an answer that would release the screen after the connected spreadsheet changed.
 *
 * @catalogue Behaviour
 * @instead writing again to find out whether a save arrived
 */
export function useSaveCheck(screen: {
  readonly save: Pick<RemoteSave, "check"> | undefined;
  /** The spreadsheet connected now. It is only compared with the one the save was sent to, never asked about. */
  readonly workbookId: string | undefined;
  /** The save the screen is holding, or `null` when it holds none. */
  readonly sent: SentSave | null;
}): SaveCheck {
  const { busy: checking, run } = usePendingAction();
  const latest = useRef(screen);
  latest.current = screen;
  const closed = useRef(false);
  // A layout effect, because one that waits for a paint is never registered on a screen that closes before it.
  useLayoutEffect(
    () => () => {
      closed.current = true;
    },
    [],
  );

  /** The screen is gone, or holds another save. `null` is not another save: the session can let go of it first. */
  function movedOn(from: SentSave): boolean {
    const { sent } = latest.current;
    return (
      closed.current || (sent !== null && (sent.commandId !== from.commandId || sent.workbookId !== from.workbookId))
    );
  }

  async function check(notChecked: string, onAnswer: (answer: CheckResult) => void): Promise<void> {
    const { save, sent } = screen;
    if (sent === null) return;
    const unknown: CheckResult = { status: "cannot-tell", message: notChecked };
    await run(async () => {
      try {
        const answer =
          save === undefined || sent.workbookId === undefined
            ? unknown
            : await save.check(sent.commandId, sent.workbookId);
        if (movedOn(sent)) return;
        const now = latest.current;
        const sameWorkbook = now.save !== undefined && now.workbookId === sent.workbookId;
        onAnswer(sameWorkbook || isUncertainSave(answer) ? answer : unknown);
      } catch {
        // Also when the screen could not take the answer in: it then still holds the save as uncertain.
        if (!movedOn(sent)) onAnswer(unknown);
      }
    });
  }

  return { checking, check };
}
