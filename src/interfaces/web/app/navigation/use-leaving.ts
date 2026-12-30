import { useEffect, useRef, useState } from "preact/hooks";
import { useLeaveGuard } from "../../shared/hooks/use-leave-guard";
import type { NavigationLock } from "../navigation-lock";

/** The warning that stops someone from leaving unsaved work, and their choice to go anyway. */
export function useLeaving(lock: NavigationLock | null) {
  const [notice, setNotice] = useState("");
  // Where the person was going when unsaved values stopped them, and whether they chose to go anyway.
  const [leaveTo, setLeaveTo] = useState<string | null>(null);
  const leaving = useRef(false);
  // A warning about leaving is about the draft or review that prompted it: it must not come back for the next one.
  useEffect(() => {
    if (lock !== null) return;
    setNotice("");
    setLeaveTo(null);
    leaving.current = false;
  }, [lock]);
  useLeaveGuard(lock !== null);
  return {
    notice,
    leaveTo,
    /** True from the choice to go anyway until a page is shown. */
    leaving,
    stopped: (message: string, destination: string): void => {
      setNotice(message);
      setLeaveTo(destination);
    },
    clearNotice: (): void => {
      setNotice("");
    },
    leaveAnyway: (destination: string): void => {
      leaving.current = true;
      setNotice("");
      window.location.hash = destination;
    },
  };
}

export type Leaving = ReturnType<typeof useLeaving>;
