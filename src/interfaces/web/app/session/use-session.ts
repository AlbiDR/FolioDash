import type { SessionState } from "../../../../applications/session/session-model";
import { useEffect, useState } from "preact/hooks";
import type { IsoDate } from "../../../../core/values/iso-date";
import { deviceToday } from "./local-date";
import type { Session } from "./session";
import type { ExpenseSessionState } from "./expense/expense-session-core";
import type { CheckpointSessionState } from "./checkpoint/checkpoint-session-core";

/** Anything that holds a state and says when it changed: the session and each feature session. */
interface Observable<State> {
  readonly state: State;
  subscribe(listener: () => void): () => void;
}

/**
 * The store's current state, redrawn whenever it changes. It is read from the store being drawn, so changing to another
 * store (demo mode) never shows one more frame of the old one.
 */
function useObservable<State>(store: Observable<State>): State {
  const [, setState] = useState(store.state);
  useEffect(() => {
    setState(store.state);
    return store.subscribe(() => {
      setState(store.state);
    });
  }, [store]);
  return store.state;
}

export const useExpenses = (session: Session): ExpenseSessionState => useObservable(session.expenses);

export const useCheckpoints = (session: Session): CheckpointSessionState => useObservable(session.checkpoints);

/** The session's current state, redrawn whenever it changes. */
export const useSession = (session: Session): SessionState => useObservable(session);

/**
 * Today on this device. It is looked at every minute, so it changes at midnight and after the device slept through it, and
 * what uses it is drawn again only when the date is another one.
 */
export function useToday(): IsoDate {
  const [today, setToday] = useState(() => deviceToday(Date.now()));
  useEffect(() => {
    const timer = window.setInterval(() => {
      setToday(deviceToday(Date.now()));
    }, 60_000);
    return () => {
      window.clearInterval(timer);
    };
  }, []);
  return today;
}

/** The current time, refreshed on an interval, so "synced 5 minutes ago" stays true without a reload. */
export function useNow(intervalMilliseconds: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(Date.now());
    }, intervalMilliseconds);
    return () => {
      window.clearInterval(timer);
    };
  }, [intervalMilliseconds]);
  return now;
}
