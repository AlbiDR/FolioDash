import { useCallback, useRef, useState } from "preact/hooks";
import type { Session } from "../session/session";
import { type DemoSituation, readDemoSituation, writeDemoSituation } from "./demo-situations";

/** Demo mode while it is on: what the made-up account started as, and the session that stands in for the person's own. */
export interface OpenDemo {
  /** Another one each time demo mode starts, so no screen carries anything over from the time before. */
  readonly id: string;
  readonly situation: DemoSituation;
  readonly session: Session;
}

export interface DemoMode {
  readonly open: OpenDemo | null;
  /** Starts demo mode, or starts it again from the beginning. It says whether it opened. */
  readonly start: (situation: DemoSituation) => Promise<boolean>;
  readonly leave: () => void;
  /** Finishes a switch whose page change was overtaken by another one: every page change ends with it, a cancelled one too. */
  readonly settle: () => void;
}

const windowStorage = (): Storage => window.sessionStorage;

/** The made-up account is fetched only when someone asks for it, so it costs an ordinary visit nothing. */
async function openDemo(situation: DemoSituation): Promise<OpenDemo | null> {
  try {
    const { openDemoAccount } = await import("./demo-account");
    // Only FolioDash Dev names a key (config/vite.dev-app.config.ts). Everybody else's demo starts with market prices off.
    const session = await openDemoAccount(situation, undefined, import.meta.env.VITE_DEMO_PRICE_KEY);
    return { id: crypto.randomUUID(), situation, session };
  } catch {
    return null;
  }
}

/** What a reload found, for the first drawing of the app. */
let resumed: OpenDemo | null = null;

/**
 * After a reload in demo mode: opens it before anything is drawn, so the person's own figures never show in between.
 * `null` when there is nothing to wait for, which is every ordinary visit.
 */
export function resumeDemo(): Promise<void> | null {
  const situation = readDemoSituation(windowStorage);
  if (situation === null) return null;
  return openDemo(situation).then((demo) => {
    resumed = demo;
    if (demo === null) writeDemoSituation(windowStorage, null);
  });
}

/** `change` carries out the switch: the app turns the page over with it. */
export function useDemoMode(change: (commit: () => void) => void): DemoMode {
  const [open, setOpen] = useState<OpenDemo | null>(() => resumed);
  // A page change that overtakes another one drops what that one was to do, so what was asked for is kept here.
  const wanted = useRef(open);
  const settle = useCallback(() => {
    setOpen(wanted.current);
  }, []);
  const start = useCallback(
    async (situation: DemoSituation): Promise<boolean> => {
      const demo = await openDemo(situation);
      if (demo === null) return false;
      writeDemoSituation(windowStorage, situation);
      wanted.current = demo;
      change(settle);
      return true;
    },
    [change, settle],
  );
  const leave = useCallback(() => {
    resumed = null;
    writeDemoSituation(windowStorage, null);
    wanted.current = null;
    change(settle);
  }, [change, settle]);
  return { open, start, leave, settle };
}
