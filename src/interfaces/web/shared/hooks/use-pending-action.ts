import { useCallback, useRef, useState } from "preact/hooks";

/** Whether an action is running, and the way to start one. */
export interface PendingAction {
  /** From the press to the end. Give it to what must wait or show the work: a `PendingButton`, `disabled`, a status line. */
  readonly busy: boolean;
  /**
   * Starts the action unless one is already running, and answers with what it came to, or with `undefined` when it was
   * not started. An error the action throws is thrown again here, never read as a refusal: a save that threw may still
   * have reached the spreadsheet, and only the caller can tell what that means.
   */
  readonly run: <Result>(action: () => Promise<Result>) => Promise<Result | undefined>;
}

/**
 * Runs one action at a time: a press while one is running does nothing, and busy always ends, whether the action
 * succeeds, is refused or throws. It never tries again. One hook covers every action that must wait for the others.
 *
 * Leaving the screen does not cancel the action, which still reports to whoever started it.
 *
 * @catalogue Behaviour
 * @instead a busy flag kept by hand around an action
 */
export function usePendingAction(): PendingAction {
  // Two presses can arrive before a render shows the first, so the guard cannot be the state.
  const running = useRef(false);
  const [busy, setBusy] = useState(false);
  const run = useCallback(async <Result>(action: () => Promise<Result>): Promise<Result | undefined> => {
    if (running.current) return undefined;
    running.current = true;
    setBusy(true);
    try {
      return await action();
    } finally {
      running.current = false;
      setBusy(false);
    }
  }, []);
  return { busy, run };
}
